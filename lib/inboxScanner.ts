import type { gmail_v1 } from "googleapis";
import { audit, db, save } from "./store";
import { processCreatorReply } from "./engine";
import { gmail, isLive, noteAuthError } from "./google";
import { htmlToText, stripQuoted } from "./quote";
import { isTerminal, rosterOf } from "./stateMachine";
import { batchOf, liveBatches } from "./campaigns";
import type { Thread } from "./types";

const dec = (s?: string | null) => Buffer.from(s ?? "", "base64url").toString("utf8");

/** Prefer text/plain; fall back to stripped HTML. */
export function extractBody(p?: gmail_v1.Schema$MessagePart): string {
  let plain = "", html = "";
  const walk = (x?: gmail_v1.Schema$MessagePart) => {
    if (!x) return;
    if (x.mimeType === "text/plain" && x.body?.data && !plain) plain = dec(x.body.data);
    else if (x.mimeType === "text/html" && x.body?.data && !html) html = dec(x.body.data);
    x.parts?.forEach(walk);
  };
  walk(p);
  return plain || htmlToText(html);
}

const header = (m: gmail_v1.Schema$Message, name: string) => m.payload?.headers?.find((h) => h.name?.toLowerCase() === name)?.value ?? "";
export const senderEmail = (from: string) => (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();

/**
 * Which invitation does this reply belong to? Only the (already allowlisted) sender's threads, across all running campaigns.
 * The Gmail thread is definitive; then the [INV-xxx] tag; then the newest unfinished one. Two uploads that reuse INV-001 for
 * the same address resolve to the newest unfinished campaign.
 */
export function matchThread(threads: Thread[], sender: string, subject: string, threadId: string): Thread | undefined {
  const tag = subject.match(/\[([^\]]+)\]/)?.[1]?.toLowerCase();
  const mine = threads.filter((t) => t.creator.email.toLowerCase() === sender)
    .sort((a, b) => Number(isTerminal(a)) - Number(isTerminal(b)) || (b.batch_id ?? "").localeCompare(a.batch_id ?? "")); // unfinished first, newest campaign first
  return mine.find((t) => t.threadId && t.threadId === threadId)
    ?? mine.find((t) => t.invite_id.toLowerCase() === tag)
    ?? mine[0];
}

const MAX_FETCH = 50;
let running: Promise<{ checked: number; processed: number }> | null = null;
/** One scan at a time, even if the worker, cron and a manual click overlap. */
export const syncInbox = () => (running ??= doSync().catch((e) => { noteAuthError((e as Error).message); throw e; }).finally(() => { running = null; }));

async function doSync() {
  const d = db();
  const batches = liveBatches();
  if (!isLive() || !batches.length) return { checked: 0, processed: 0 };
  const g = gmail();
  const known = new Set([...d.seen, ...d.ignored]);
  const threads = batches.flatMap((b) => b.threads);
  const roster = rosterOf(threads); // creators of every running campaign

  const ids: string[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 3 && ids.length < MAX_FETCH; page++) {
    const r = await g.users.messages.list({ userId: "me", q: "is:unread in:inbox", maxResults: 100, pageToken });
    for (const m of r.data.messages ?? []) if (m.id && !known.has(m.id) && ids.length < MAX_FETCH) ids.push(m.id);
    if (!(pageToken = r.data.nextPageToken ?? undefined)) break;
  }

  // Headers for all candidates, 10 at a time. A failed fetch is skipped (and retried next scan, since it was never claimed).
  const metas: gmail_v1.Schema$Message[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const got = await Promise.all(ids.slice(i, i + 10).map((id) => g.users.messages.get({ userId: "me", id, format: "metadata", metadataHeaders: ["From", "Subject", "Message-ID"] }).then((r) => r.data, () => null)));
    metas.push(...got.filter((m): m is gmail_v1.Schema$Message => !!m));
  }

  let processed = 0;
  for (const meta of metas) {
    const id = meta.id!;
    // GATE 1: headers only. Nothing else happens until the sender is proven to be on the Excel roster.
    const from = senderEmail(header(meta, "from")), subject = header(meta, "subject");
    const ignore = (detail: string) => { d.ignored.push(id); audit({ kind: "IGNORED", sender: from, subject, detail }); };
    // Same mailbox, different +tag (mail sent to squad_1+cp1@ answered from squad_1@): accepted only inside the Gmail thread we started with that creator.
    const base = (e: string) => e.replace(/\+[^@]*@/, "@");
    const sender = roster.has(from) ? from : threads.find((x) => x.threadId && x.threadId === meta.threadId && base(x.creator.email.toLowerCase()) === base(from))?.creator.email.toLowerCase() ?? from;
    if (!roster.has(sender)) { ignore("Sender not in Excel roster"); continue; } // untouched: no reply, still UNREAD, 0 AI tokens
    const t = matchThread(threads, sender, subject, meta.threadId ?? "")!;
    if (Number(meta.internalDate) < Date.parse(batchOf(t)?.createdAt ?? "")) { ignore("Received before this outreach batch started"); continue; }

    d.seen.push(id); // claim first: a failure must never cause a duplicate auto-reply
    let text: string;
    try {
      const full = (await g.users.messages.get({ userId: "me", id, format: "full" })).data;
      text = stripQuoted(extractBody(full.payload));
      await g.users.messages.modify({ userId: "me", id, requestBody: { removeLabelIds: ["UNREAD"] } }); // only this creator email is marked read
    } catch { d.seen.splice(d.seen.lastIndexOf(id), 1); continue; } // nothing was sent yet, so release the claim and retry next scan
    await processCreatorReply(t.invite_id, text, { gmailId: id, threadId: meta.threadId ?? undefined, messageId: header(meta, "message-id") || undefined, subject }, t.batch_id);
    processed++;
  }
  if (d.seen.length > 3000) d.seen.splice(0, d.seen.length - 3000);
  if (d.ignored.length > 3000) d.ignored.splice(0, d.ignored.length - 3000);
  save();
  return { checked: ids.length, processed };
}
