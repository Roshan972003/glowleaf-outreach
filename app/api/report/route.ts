import { NextResponse } from "next/server";
import { api, db } from "../../../lib/store";
import { isTerminal } from "../../../lib/stateMachine";
export const dynamic = "force-dynamic";

/** The campaign at a glance, for scripts: per-invitation outcome, escalations and the manager summary text. */
async function handler() {
  const { batch, emails } = db();
  if (!batch) return NextResponse.json({ status: "NONE" });
  const summaries = emails.filter((e) => e.subject === "Creator outreach summary");
  return NextResponse.json({
    status: batch.status,
    complete: batch.threads.length > 0 && batch.threads.every(isTerminal),
    summary_sent: batch.summarySent,
    summary: summaries.map((e) => e.body).join("\n"),
    invitations: batch.threads.map((t) => ({ invite_id: t.invite_id, creator_email: t.creator.email, state: t.state, agreed_fee: t.agreed_fee, current_offer: t.current_offer, reminder_used: t.reminder_used, counter_used: t.counter_used, clarification_used: t.clarification_used, do_not_contact: t.do_not_contact, decision: t.why ?? null })),
    escalations: emails.filter((e) => e.subject.startsWith("ESCALATION")).map((e) => ({ subject: e.subject, to: e.to })),
    errors: batch.errors, tokens: batch.tokens, demo: !!batch.demo,
  });
}
export const GET = api(handler);
