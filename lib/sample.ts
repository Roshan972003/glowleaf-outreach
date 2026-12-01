import { newThread } from "./stateMachine";
import * as T from "./templates";

/** Every email the agent can send, rendered against a sample creator (Email Studio + tests). */
export function sampleEmails() {
  const mk = () => newThread(
    { creator_id: "C001", name: "Riya Kapoor", email: "riya.kapoor@example.com", niche: "Skincare", standard_fee: 10000, max_fee: 14000 },
    { invite_id: "INV-001", creator_id: "C001", campaign: "Glow Serum Launch", deliverables: "1 Reel and 2 Stories", post_deadline: "2026-12-15", manager_email: "manager@example.com" },
  );
  const t = mk(), c = mk(); c.current_offer = 14000; c.counter_used = true;
  const ok = mk(); ok.agreed_fee = 12000;
  return [
    { key: "outreach", label: "First outreach", when: "Sent to every creator once the workbook passes validation.", ...T.outreach(t) },
    { key: "counter", label: "Counter-offer", when: "Creator asks above the max fee (sent once, at the max).", ...T.counter(c) },
    { key: "confirmation", label: "Deal confirmed", when: "Explicit yes, or an ask at or under the max fee.", ...T.confirmation(ok) },
    { key: "clarify", label: "Clarification", when: "Reply was vague (asked once).", ...T.clarify(t) },
    { key: "reminder", label: "Reminder", when: "No reply within the wait window (sent once).", ...T.reminder(t) },
    { key: "refusal", label: "Polite refusal", when: "Still above the max fee after the one counter.", ...T.refusal(c) },
    { key: "closeout", label: "Close-out", when: "Creator declined, or stayed unclear twice.", ...T.closeout(t) },
    { key: "escalation", label: "Manager escalation", when: "Creator asked for something outside the brief.", ...T.escalation(t, "Exclusivity request", "Happy with the fee, but I'd need 3 months of category exclusivity.") },
    { key: "summary", label: "Batch summary", when: "Every invitation reached a final state (plain text, one line each).", ...T.summaries([{ ...ok, state: "CONFIRMED" }, { ...mk(), invite_id: "INV-002", state: "DECLINED" }, { ...mk(), invite_id: "INV-003", state: "NO_RESPONSE" }, { ...mk(), invite_id: "INV-004", state: "ESCALATED" }])[0] },
  ];
}
