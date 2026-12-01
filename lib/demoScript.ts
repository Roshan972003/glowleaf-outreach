/** Scripted creator behaviour for the guided demo: every business rule fires at least once. */
export interface DemoStep { inv: string; kind: "reply" | "silence"; text?: string; title: string; caption: string }

export const DEMO_STEPS: DemoStep[] = [
  { inv: "INV-001", kind: "reply", text: "Hi! Yes, happy to do it.", title: "A clean yes", caption: "An explicit yes locks the offered fee. Confirmed at ₹10,000 with zero negotiation." },
  { inv: "INV-002", kind: "reply", text: "Love the brief! Could you do ₹10,500?", title: "Counter within budget", caption: "The ask is at or under the creator's max fee, so it is accepted automatically at their number." },
  { inv: "INV-004", kind: "reply", text: "My rate for this is ₹16,000.", title: "Over the ceiling", caption: "Above max fee. The agent counters exactly once, at the max. It never goes higher." },
  { inv: "INV-008", kind: "reply", text: "I'd need ₹12k for this one.", title: "Another over-ceiling ask", caption: "Same rule, different creator. The ₹12k shorthand is parsed with plain code, no AI tokens." },
  { inv: "INV-008", kind: "reply", text: "Okay, ₹8,000 works for me.", title: "Accepts the counter", caption: "Yes to the countered amount confirms the deal at the max fee." },
  { inv: "INV-004", kind: "reply", text: "Sorry, I can't go below ₹14,000.", title: "Still too high", caption: "The one counter is spent, so the thread is politely declined and locked." },
  { inv: "INV-003", kind: "reply", text: "Fine with the fee, but I'd need 3 months of category exclusivity.", title: "Out-of-brief ask", caption: "Exclusivity isn't in the brief. The agent doesn't answer; it escalates to the manager and locks the thread." },
  { inv: "INV-005", kind: "reply", text: "Hmm, let me think about it.", title: "Vague reply", caption: "Unclear, so the agent asks once for clarification, with clear options." },
  { inv: "INV-005", kind: "reply", text: "Not sure yet, will see.", title: "Still vague", caption: "Second unclear reply is treated as a no. Polite close-out, thread locked." },
  { inv: "INV-007", kind: "reply", text: "Please don't contact me again.", title: "Opt-out", caption: "Instant, permanent block. No reply is sent and this creator is never emailed again, even in future batches." },
  { inv: "INV-006", kind: "silence", title: "Silence", caption: "No reply, so one polite reminder goes out." },
  { inv: "INV-006", kind: "silence", title: "Still silent", caption: "Second timeout, so NO RESPONSE. Everything is resolved, which triggers the manager summary automatically." },
];
