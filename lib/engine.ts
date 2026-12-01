import { audit, db, save } from "./store";
import { classify } from "./classifier";
import { send, receive, type InboundMeta } from "./mailer";
import { isTerminal, newThread, onReply, onSilence, type Step } from "./stateMachine";
import * as T from "./templates";
import { errorReport, parseWorkbook } from "./validator";
import type { Batch, SilenceMode } from "./types";

/** Gatekeeper then outreach. Any validation error => batch ABORTED and zero emails. */
export async function startBatch(buf: Buffer | Uint8Array, demo = false): Promise<Batch> {
  const p = parseWorkbook(buf);
  const batch: Batch = { id: `B${Date.now()}`, createdAt: new Date().toISOString(), status: p.ok ? "ACTIVE" : "ABORTED", errors: p.errors, report: p.ok ? "" : errorReport(p.errors), summarySent: false, tokens: 0, threads: [], ...(demo ? { demo: true } : {}) };
  db().batch = batch;
  db().emails = [];
  Object.assign(db(), { audit: [], ignored: [], ignoredCount: 0 }); // new roster: re-evaluate previously ignored mail
  if (!p.ok) { save(); return batch; }

  for (const inv of p.invites) {
    const creator = p.creators.find((c) => c.creator_id === inv.creator_id)!;
    const t = newThread(creator, inv);
    batch.threads.push(t);
    if (db().doNotContact.includes(creator.email.toLowerCase())) {
      t.state = "DECLINED"; t.do_not_contact = true; t.note = "Skipped: creator previously opted out.";
      continue;
    }
    await send(T.outreach(t), t);
  }
  await maybeSummarize();
  save();
  return batch;
}

async function apply(step: Step) {
  for (const d of step.drafts) await send(d, step.thread);
  if (step.thread.do_not_contact) {
    const e = step.thread.creator.email.toLowerCase();
    if (!db().doNotContact.includes(e)) db().doNotContact.push(e);
  }
  await maybeSummarize();
  save();
}

export async function processCreatorReply(inviteId: string, text: string, meta: InboundMeta = {}) {
  const b = db().batch;
  const t = b?.threads.find((x) => x.invite_id === inviteId);
  if (!b || !t) throw new Error("Unknown invitation");
  receive(t, text, meta);
  const src = meta.gmailId ? "Gmail reply" : "Simulated reply";
  if (isTerminal(t) || t.do_not_contact) { // locked: stored but never acted on
    audit({ kind: "LOCKED", sender: t.creator.email, subject: meta.subject || t.invite_id, invite_id: t.invite_id, detail: `${src}: thread is ${t.state}, no response sent` });
    return t;
  }
  const { result, tokens } = await classify(text, t.current_offer);
  b.tokens += tokens;
  await apply(onReply(t, result, text));
  audit({ kind: "VERIFIED", sender: t.creator.email, subject: meta.subject || t.invite_id, invite_id: t.invite_id, detail: `${src} from Excel roster → ${result.intent}${result.proposed_fee ? ` ₹${result.proposed_fee}` : ""} → ${t.state}` });
  return t;
}

export async function handleSilence(inviteId?: string) {
  const b = db().batch;
  if (!b) return;
  for (const t of b.threads) if (!isTerminal(t) && (!inviteId || t.invite_id === inviteId)) await apply(onSilence(t));
}

const WAIT_MS: Record<SilenceMode, number> = { manual: Infinity, "2min": 2 * 60_000, "45min": 45 * 60_000 };

/** Automatic silence timer: reminder after the wait, NO_RESPONSE after a second wait. */
export async function checkSilence(now = Date.now()) {
  const b = db().batch;
  const wait = WAIT_MS[db().silence];
  if (!b || b.status !== "ACTIVE" || !isFinite(wait)) return 0;
  let n = 0;
  for (const t of b.threads) {
    if (isTerminal(t) || !t.lastOutAt || now - Date.parse(t.lastOutAt) < wait) continue;
    await apply(onSilence(t)); n++;
  }
  return n;
}

async function maybeSummarize() {
  const b = db().batch;
  if (!b || b.summarySent || b.status !== "ACTIVE" || !b.threads.every(isTerminal)) return;
  b.summarySent = true;
  for (const d of T.summaries(b.threads)) await send(d);
}
