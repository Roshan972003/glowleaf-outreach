import { compose, type Block } from "./emailKit";
import type { Draft, Thread } from "./types";

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
// One subject for the whole creator thread: starts with [INV-XXX] and stays identical so Gmail threads every reply.
export const threadSubject = (t: Thread) => `[${t.invite_id}] Glowleaf Skincare — ${t.inv.campaign} Collaboration`;

const first = (t: Thread) => t.creator.name.split(" ")[0];
const items = (s: string) => s.split(/\s*(?:,|&|\+|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean);
export const fmtDate = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : s;
};
const recap = (t: Thread): Block => ({ t: "kv", v: [["Campaign", t.inv.campaign], ["Deliverables", items(t.inv.deliverables).join(" · ")], ["Post deadline", fmtDate(t.inv.post_deadline)]] });

const mk = (t: Thread, preheader: string, heading: string, blocks: Block[]): Draft => {
  const { text, html } = compose({ greeting: `Hi ${first(t)},`, preheader, heading, blocks });
  return { to: t.creator.email, subject: threadSubject(t), body: text, html, invite_id: t.invite_id };
};

export const outreach = (t: Thread) => mk(t, `${inr(t.current_offer)} for ${t.inv.deliverables}, post by ${fmtDate(t.inv.post_deadline)}`, `Let's create ${t.inv.campaign} together`, [
  { t: "p", v: `I'm reaching out from Glowleaf Skincare, a Mumbai skincare brand. Your ${t.creator.niche.toLowerCase()} content is just what our community loves, and we'd be delighted to have you on board for **${t.inv.campaign}**.` },
  { t: "callout", label: "Our offer", value: inr(t.current_offer), sub: "for the deliverables below" },
  recap(t),
  { t: "p", v: `**How to reply:** just say **YES** to accept ${inr(t.current_offer)}, or tell us the rate that works for you. A quick "no thanks" is completely fine too.` },
  { t: "small", v: "Replies are usually answered within a few minutes." },
]);

export const confirmation = (t: Thread) => mk(t, `Confirmed at ${inr(t.agreed_fee!)}`, "It's a deal", [
  { t: "p", v: `Wonderful, we're thrilled to have you on **${t.inv.campaign}**. Here's what we've locked in:` },
  { t: "callout", label: "Agreed fee", value: inr(t.agreed_fee!), sub: "confirmed" },
  recap(t),
  { t: "p", v: "Our team will be in touch shortly with next steps. Thank you!" },
]);

export const counter = (t: Thread) => mk(t, `Our best and final offer: ${inr(t.current_offer)}`, "Our best offer", [
  { t: "p", v: `Thank you for sharing your rate, and for your interest in **${t.inv.campaign}**. We work to a fixed budget for this campaign, and the most we can offer is:` },
  { t: "callout", label: "Best and final offer", value: inr(t.current_offer), sub: items(t.inv.deliverables).join(" · ") },
  { t: "p", v: `If that works, reply **YES** and we'll lock it in right away.` },
  { t: "small", v: "If it doesn't fit, no hard feelings at all. Just let us know." },
]);

export const refusal = (t: Thread) => mk(t, "Thank you for considering us", "Thank you for your time", [
  { t: "p", v: `We really appreciate you considering **${t.inv.campaign}**. Unfortunately we can't go beyond ${inr(t.creator.max_fee)} for this campaign, so we won't be able to move forward this time.` },
  { t: "p", v: "We'd love to work together on a future campaign, and we'll keep your work in mind." },
]);

export const clarify = (t: Thread) => mk(t, `Quick check on ${t.inv.campaign}`, "A quick check", [
  { t: "p", v: "Thanks for getting back to us! We want to get this right, and we weren't quite sure what you meant. Could you reply with one of these?" },
  { t: "list", v: [`**YES** to go ahead at ${inr(t.current_offer)} for ${t.inv.deliverables}`, "**A number** (e.g. 12,000) if you'd like a different fee", "**NO** if it isn't a fit this time"] },
]);

export const closeout = (t: Thread) => mk(t, "Closing this one out", "Closing this one out", [
  { t: "p", v: `Thank you for your time. As we haven't been able to confirm the details for **${t.inv.campaign}**, we'll close this one out for now.` },
  { t: "p", v: "Wishing you all the best, and we hope to collaborate in future." },
]);

export const reminder = (t: Thread) => mk(t, `Still keen to work with you on ${t.inv.campaign}`, "A gentle nudge", [
  { t: "p", v: `Just a quick follow-up on our invitation to join **${t.inv.campaign}**. The offer is still open:` },
  { t: "callout", label: "Our offer", value: inr(t.current_offer), sub: `post by ${fmtDate(t.inv.post_deadline)}` },
  recap(t),
  { t: "p", v: "Reply **YES** to accept, or tell us your rate. Would love to hear from you when you get a moment." },
]);

export const escalation = (t: Thread, ask: string, creatorText: string): Draft => {
  const { text, html } = compose({
    greeting: "Hi,", preheader: `${t.creator.name} asked for something outside the brief`, heading: "Needs your decision",
    footer: "Sent automatically by the Glowleaf outreach agent. No reply has been sent to the creator.",
    blocks: [
      { t: "p", v: `**${t.creator.name}** asked for something outside the brief, so the agent neither accepted nor rejected it and paused the thread.` },
      { t: "callout", label: "Their ask", value: ask },
      { t: "kv", v: [["Creator", `${t.creator.name} (${t.creator.email})`], ["Invitation", t.invite_id], ["Campaign", t.inv.campaign], ["Deliverables", t.inv.deliverables], ["Standard fee", inr(t.creator.standard_fee)], ["Max fee", inr(t.creator.max_fee)], ["Current offer", inr(t.current_offer)]] },
      { t: "p", v: "**Their message:**" },
      { t: "quote", v: creatorText },
      { t: "p", v: `**Next step:** reply to the creator directly at ${t.creator.email}. The thread is locked, so the agent will not contact them again.` },
    ],
  });
  return { to: t.inv.manager_email, subject: `ESCALATION [${t.invite_id}]`, invite_id: t.invite_id, body: text, html };
};

const LABEL: Record<string, string> = { NO_RESPONSE: "NO RESPONSE" };
// Spec: strictly one pipe-delimited line per invitation, so no HTML part.
export function summary(threads: Thread[]): Draft {
  const lines = [...threads].sort((a, b) => a.invite_id.localeCompare(b.invite_id, undefined, { numeric: true }))
    .map((t) => `${t.invite_id} | ${LABEL[t.state] ?? t.state} |${t.state === "CONFIRMED" ? ` ${t.agreed_fee}` : ""}`);
  return { to: threads[0].inv.manager_email, subject: "Creator outreach summary", body: lines.join("\n"), invite_id: null };
}

/** One summary per manager: each gets the lines for their own invitations only. */
export function summaries(threads: Thread[]): Draft[] {
  const by = new Map<string, Thread[]>();
  for (const t of threads) { const k = t.inv.manager_email.toLowerCase(); by.set(k, [...(by.get(k) ?? []), t]); }
  return [...by.values()].map(summary);
}
