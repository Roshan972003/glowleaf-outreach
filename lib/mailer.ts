import nodemailer from "nodemailer";
import { db, save } from "./store";
import { gmail, isLive, noteAuthError } from "./google";
import { buildRaw } from "./mime";
import { findBatch } from "./campaigns";
import { threadSubject } from "./templates";
import type { Draft, Email, Thread } from "./types";

/**
 * Stores every email. Live mode sends through Gmail (threaded for creator mails); otherwise SMTP if configured, else simulated.
 * Pass `t` for mail belonging to a creator thread: it supplies threadId / In-Reply-To / References.
 */
export async function send(d: Draft, t?: Thread, batchId?: string): Promise<Email> {
  const s = db().settings;
  const thr = t && d.subject === threadSubject(t) ? t : undefined; // only the creator conversation threads; escalations/summaries never join it, even if manager and creator share an address
  const bid = t?.batch_id ?? batchId;
  const live = isLive() && !findBatch(bid)?.demo; // demo campaigns use fake addresses: never really sent
  const from = live ? db().google.connected_email : s.from || "outreach@glowleaf.local";
  const e: Email = { id: db().nextId++, at: new Date().toISOString(), direction: "out", from, ...d, smtp: "skipped", via: "sim", stateAfter: t?.state, batch_id: bid };
  db().emails.push(e);

  if (live) {
    e.via = "gmail";
    try {
      const g = gmail();
      const raw = buildRaw({ from, to: d.to, subject: d.subject, body: d.body, html: d.html, inReplyTo: thr?.refs?.at(-1), references: thr?.refs });
      const res = await g.users.messages.send({ userId: "me", requestBody: { raw, threadId: thr?.threadId } });
      e.gmailId = res.data.id!; e.threadId = res.data.threadId!; e.smtp = "sent";
      db().seen.push(e.gmailId); // never treat our own sent mail as an inbound reply
      const meta = await g.users.messages.get({ userId: "me", id: e.gmailId, format: "metadata", metadataHeaders: ["Message-ID"] });
      e.messageId = meta.data.payload?.headers?.find((h) => h.name?.toLowerCase() === "message-id")?.value ?? undefined;
      if (thr) { thr.threadId ||= e.threadId; if (e.messageId) thr.refs = [...(thr.refs ?? []), e.messageId]; }
    } catch (err) { e.smtp = "failed"; e.smtpError = String((err as Error).message).slice(0, 200); noteAuthError(e.smtpError); }
  } else if (s.host && s.user) {
    e.via = "smtp";
    try {
      await nodemailer.createTransport({ host: s.host, port: s.port, secure: s.secure, auth: { user: s.user, pass: s.pass } })
        .sendMail({ from, to: d.to, subject: d.subject, text: d.body, html: d.html });
      e.smtp = "sent";
    } catch (err) { e.smtp = "failed"; e.smtpError = String((err as Error).message).slice(0, 200); }
  }
  if (thr) thr.lastOutAt = e.at;
  save();
  return e;
}

export interface InboundMeta { gmailId?: string; threadId?: string; messageId?: string; subject?: string }

export function receive(t: Thread, body: string, m: InboundMeta = {}): Email {
  const e: Email = { id: db().nextId++, at: new Date().toISOString(), direction: "in", from: t.creator.email, to: db().google.connected_email || db().settings.from || "outreach@glowleaf.local", subject: m.subject || `Re: [${t.invite_id}]`, body, invite_id: t.invite_id, batch_id: t.batch_id, via: m.gmailId ? "gmail" : "sim", ...m };
  db().emails.push(e);
  if (m.threadId) t.threadId ||= m.threadId;
  if (m.messageId) t.refs = [...(t.refs ?? []), m.messageId];
  save();
  return e;
}
