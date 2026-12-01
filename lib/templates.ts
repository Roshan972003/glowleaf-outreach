import type { Draft, Thread } from "./types";

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
// One subject for the whole creator thread: starts with [INV-XXX] and stays identical so Gmail threads every reply.
export const threadSubject = (t: Thread) => `[${t.invite_id}] Glowleaf Skincare — ${t.inv.campaign} Collaboration`;
const sign = "\nWarm regards,\nGlowleaf Skincare Partnerships\nMumbai";
const mk = (t: Thread, body: string): Draft => ({ to: t.creator.email, subject: threadSubject(t), body: `Hi ${t.creator.name.split(" ")[0]},\n\n${body}\n${sign}`, invite_id: t.invite_id });

export const outreach = (t: Thread) => mk(t,
  `We'd love to collaborate with you on "${t.inv.campaign}".\n\nDeliverables: ${t.inv.deliverables}\nPost deadline: ${t.inv.post_deadline}\nFee offered: ${inr(t.current_offer)}\n\nIf this works for you, just reply "Yes". If you'd like to discuss the fee, tell us the number you have in mind.`);
export const confirmation = (t: Thread) => mk(t,
  `It's a deal! We've confirmed ${inr(t.agreed_fee!)} for ${t.inv.deliverables} (${t.inv.campaign}), with the post live by ${t.inv.post_deadline}. We'll be in touch with next steps shortly.`);
export const counter = (t: Thread) => mk(t,
  `Thank you for sharing your rate. The most we can offer for this campaign is ${inr(t.current_offer)} — this is our final figure. Let us know if you'd like to go ahead at ${inr(t.current_offer)}.`);
export const refusal = (t: Thread) => mk(t,
  `Thank you for your time and for considering us. Unfortunately we can't go beyond ${inr(t.creator.max_fee)} for this campaign, so we won't be able to move forward this time. We'd love to work together on a future one.`);
export const clarify = (t: Thread) => mk(t,
  `Thanks for getting back to us! We weren't sure we understood your reply. Could you confirm whether you're happy to proceed at ${inr(t.current_offer)} for ${t.inv.deliverables}, or share the fee you'd like?`);
export const closeout = (t: Thread) => mk(t,
  `Thank you for your time. As we haven't been able to confirm the details, we'll close this one out for now. Wishing you all the best, and we hope to collaborate in future.`);
export const reminder = (t: Thread) => mk(t,
  `Just a gentle nudge on our invitation for "${t.inv.campaign}" (${t.inv.deliverables}, ${inr(t.current_offer)}, post by ${t.inv.post_deadline}). Would love to hear from you when you get a moment.`);

export const escalation = (t: Thread, ask: string, creatorText: string): Draft => ({
  to: t.inv.manager_email,
  subject: `ESCALATION [${t.invite_id}]`,
  invite_id: t.invite_id,
  body: `${t.creator.name} (${t.creator.email}) asked for something outside the brief.\n\nAsk: ${ask}\nCampaign: ${t.inv.campaign}\nDeliverables: ${t.inv.deliverables}\nStandard fee: ${inr(t.creator.standard_fee)} | Max fee: ${inr(t.creator.max_fee)} | Current offer: ${inr(t.current_offer)}\n\nTheir message:\n"${creatorText}"\n\nNo response has been sent to the creator. Please handle directly.`,
});

const LABEL: Record<string, string> = { NO_RESPONSE: "NO RESPONSE" };
export function summary(threads: Thread[]): Draft {
  const lines = [...threads].sort((a, b) => a.invite_id.localeCompare(b.invite_id, undefined, { numeric: true }))
    .map((t) => `${t.invite_id} | ${LABEL[t.state] ?? t.state} |${t.state === "CONFIRMED" ? ` ${t.agreed_fee}` : ""}`);
  // shortcut: one summary per batch goes to the first invitation's manager_email; split per manager if batches mix managers.
  return { to: threads[0].inv.manager_email, subject: "Creator outreach summary", body: lines.join("\n"), invite_id: null };
}
