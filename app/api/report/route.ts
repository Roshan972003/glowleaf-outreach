import { after, NextResponse } from "next/server";
import { api, db } from "../../../lib/store";
import { findBatch, latestBatch, summarize } from "../../../lib/campaigns";
import { isTerminal } from "../../../lib/stateMachine";
import { hasWork, kickLoop, loopRunning } from "../../../lib/scan";
import { appOrigin } from "../../../lib/google";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock

/** One campaign at a glance, for scripts (?batch=<id>, default the newest): per-invitation outcome, escalations, the manager summary. */
async function handler(req: Request) {
  const id = new URL(req.url).searchParams.get("batch");
  if (hasWork()) { const origin = appOrigin(req); after(async () => { if (!(await loopRunning())) await kickLoop(origin); }); } // heartbeat: a script polling the report restarts a stopped scanner
  const batch = findBatch(id) ?? (id ? undefined : latestBatch());
  const campaigns = db().batches.map(summarize);
  if (!batch) return NextResponse.json({ status: id ? "UNKNOWN_BATCH" : "NONE", campaigns }, { status: id ? 404 : 200 });
  const emails = db().emails.filter((e) => e.batch_id === batch.id);
  const summaries = emails.filter((e) => e.subject === "Creator outreach summary");
  return NextResponse.json({
    status: batch.status, batch_id: batch.id,
    complete: batch.threads.length > 0 && batch.threads.every(isTerminal),
    summary_sent: batch.summarySent,
    summary: summaries.map((e) => e.body).join("\n"),
    invitations: batch.threads.map((t) => ({ invite_id: t.invite_id, creator_email: t.creator.email, state: t.state, agreed_fee: t.agreed_fee, current_offer: t.current_offer, reminder_used: t.reminder_used, counter_used: t.counter_used, clarification_used: t.clarification_used, do_not_contact: t.do_not_contact, decision: t.why ?? null })),
    escalations: emails.filter((e) => e.subject.startsWith("ESCALATION")).map((e) => ({ subject: e.subject, to: e.to })),
    errors: batch.errors, tokens: batch.tokens, demo: !!batch.demo, campaigns,
  });
}
export const GET = api(handler, { readOnly: true });
