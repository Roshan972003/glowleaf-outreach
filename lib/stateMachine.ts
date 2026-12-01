import type { Classification, Draft, Thread } from "./types";
import { TERMINAL } from "./types";
import * as T from "./templates";

export const isTerminal = (t: Thread) => TERMINAL.includes(t.state);

export function newThread(creator: Thread["creator"], inv: Thread["inv"]): Thread {
  return { invite_id: inv.invite_id, creator, inv, state: "AWAITING_REPLY", current_offer: creator.standard_fee, agreed_fee: null, counter_used: false, clarification_used: false, reminder_used: false, do_not_contact: false };
}

export interface Step { thread: Thread; drafts: Draft[] }

const confirm = (t: Thread, fee: number): Step => {
  t.state = "CONFIRMED"; t.agreed_fee = fee;
  return { thread: t, drafts: [T.confirmation(t)] };
};
const decline = (t: Thread, d: Draft): Step => { t.state = "DECLINED"; return { thread: t, drafts: [d] }; };

/** Pure business rules: mutates + returns the thread with the emails to send. Locked threads ignore everything. */
export function onReply(t: Thread, c: Classification, text: string): Step {
  if (isTerminal(t) || t.do_not_contact) return { thread: t, drafts: [] };
  const fee = c.proposed_fee;

  if (c.intent === "opt_out") { t.state = "DECLINED"; t.do_not_contact = true; return { thread: t, drafts: [] }; }

  if (c.intent === "out_of_scope" || c.scope_issue) {
    t.state = "ESCALATED";
    return { thread: t, drafts: [T.escalation(t, c.scope_issue || "Out-of-brief request", text)] };
  }

  if (c.intent === "accept" && (fee == null || fee === t.current_offer)) return confirm(t, t.current_offer);
  if (c.intent === "accept" || c.intent === "counter") {
    if (fee == null) return clarifyOrClose(t);
    if (fee <= t.creator.max_fee) return confirm(t, fee);
    if (!t.counter_used) { t.counter_used = true; t.current_offer = t.creator.max_fee; return { thread: t, drafts: [T.counter(t)] }; }
    return decline(t, T.refusal(t));
  }

  if (c.intent === "decline") return decline(t, T.closeout(t));
  return clarifyOrClose(t);
}

function clarifyOrClose(t: Thread): Step {
  if (!t.clarification_used) { t.clarification_used = true; return { thread: t, drafts: [T.clarify(t)] }; }
  return decline(t, T.closeout(t));
}

/** No reply within the wait window. */
export function onSilence(t: Thread): Step {
  if (isTerminal(t) || t.do_not_contact) return { thread: t, drafts: [] };
  if (!t.reminder_used) { t.reminder_used = true; return { thread: t, drafts: [T.reminder(t)] }; }
  t.state = "NO_RESPONSE";
  return { thread: t, drafts: [] };
}

/** Excel-only guardrail: lowercase emails from the uploaded Creators sheet. Nothing else may ever be answered. */
export const rosterOf = (threads: Thread[]) => new Set(threads.map((t) => t.creator.email.toLowerCase()));
