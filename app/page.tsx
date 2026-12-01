import Link from "next/link";
import { ArrowRight, Bot, CheckCircle2, Clock, Download, FileSpreadsheet, Layers, Leaf, Lock, Mail, Play, Send, ShieldCheck, Trophy, Zap } from "lucide-react";
import { LandingNav } from "./landing-nav";

export const metadata = { title: "Glowleaf Outreach · Lock creator collaborations in hours, not days" };

const STEPS = [
  [FileSpreadsheet, "Upload the roster", "One Excel file: the creators, their fees, and this campaign's invitations. Every row is checked before anything is sent."],
  [Send, "Creators get an email", "Each one gets a personal, branded offer at their standard fee, with the brief and the deadline."],
  [Bot, "The agent negotiates", "Replies are read and answered by fixed rules, so no deal ever goes above the approved maximum."],
  [Mail, "The manager hears back once", "Tricky asks arrive as ESCALATION emails. When everyone is resolved she gets one summary, line by line."],
] as const;

const RULES = [
  ["Offer", "Every creator is offered the standard fee on file."],
  ["Asks up to the max", "A creator who asks for more, up to their approved maximum, is agreed to."],
  ["Asks above the max", "One counter at the maximum, never above it, whatever they say about audience or other offers. Still more? A polite no."],
  ["Out-of-brief asks", "Exclusivity or ad-reuse rights: not agreed, not refused. The manager is told in a separate ESCALATION email."],
  ["Unclear reply", "One clarification question. Still unclear? Treated as a no."],
  ["No reply", "One reminder. Still silent: NO_RESPONSE, and never contacted again."],
  ["Opt-out", "Asked not to be emailed? Never emailed again, in this campaign or any later one."],
  ["A deal", "Only when a creator clearly says yes to a specific fee."],
] as const;

const FEATURES = [
  [ShieldCheck, "Excel-only guardrail", "Only senders on your roster are ever read or answered. Every other email in the inbox is left untouched."],
  [Layers, "Fail-fast validation", "A missing sheet, an unknown creator, no email: the whole upload stops with a row-by-row fix list. Nothing goes out."],
  [Zap, "Near-zero AI cost", "Fees, rules and replies run on plain code. A model is only a fallback for the odd unclear message."],
  [Lock, "Hard fee ceiling", "The approved maximum is enforced in code, not left to judgement."],
  [Mail, "Real Gmail threads", "Every reply stays in one thread under a clear [INV-001] subject, for the creator and the manager."],
  [Trophy, "Escalate, don't guess", "The decisions that are the manager's to make reach her with full context."],
] as const;

const PREVIEW = [
  ["RK", "Riya Kapoor", "Said yes to ₹10,000 → deal locked", "Confirmed", "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"],
  ["AM", "Arjun Mehta", "Asked ₹10,500, within the ceiling → accepted", "Confirmed", "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"],
  ["SS", "Sana Sheikh", "Asked for exclusivity → escalated to manager", "Escalated", "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"],
  ["KR", "Kabir Rao", "Asked ₹16,000, above the max → countered once", "Negotiating", "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"],
] as const;

export default function Landing() {
  return (
    <div className="min-h-screen">
      <LandingNav />
      <main>
        {/* Hero */}
        <section className="relative mx-auto max-w-6xl px-4 pb-10 pt-14 text-center md:px-6 md:pt-20">
          <p className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-surface/80 px-3 py-1 text-xs text-ink/70"><Leaf className="h-3.5 w-3.5 text-brand" /> For Glowleaf Skincare, Mumbai</p>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">Lock creator deals in <span className="bg-gradient-to-r from-[#52B788] to-brand bg-clip-text text-transparent">hours, not days.</span></h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-ink/70">Upload one spreadsheet. Glowleaf emails every creator, negotiates within your approved fees, escalates the tricky asks to the brand manager, and reports back once everyone is accounted for.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/dashboard?demo=1" className="btn-primary !px-6 !py-3 !text-base"><Play className="h-4 w-4" /> Watch the guided demo <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/dashboard" className="btn !px-6 !py-3 !text-base">Open the dashboard</Link>
          </div>
          <p className="mt-4 text-sm text-ink/60">The demo runs 8 fake creators through every rule in about 90 seconds. Nothing real is sent.</p>
        </section>

        {/* Product preview (illustrative) */}
        <section className="mx-auto max-w-4xl px-4 md:px-6" aria-label="Product preview">
          <div className="card overflow-hidden" aria-hidden="true">
            <div className="flex items-center gap-1.5 border-b border-ink/[0.08] px-4 py-2.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" /><span className="ml-3 text-xs text-ink/60">Glowleaf Outreach · Glow Serum Launch</span></div>
            <ul>
              {PREVIEW.map(([ini, name, why, status, tone]) => (
                <li key={name} className="flex items-center gap-3 border-b border-ink/[0.06] px-4 py-3 last:border-0">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] text-xs font-semibold text-white">{ini}</span>
                  <div className="min-w-0 flex-1 text-left"><p className="text-sm font-medium">{name}</p><p className="truncate text-xs text-ink/60">{why}</p></div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{status}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-2 text-center text-xs text-ink/60">Illustration. The real dashboard shows live status for every creator.</p>
        </section>

        {/* Problem -> outcome (numbers from the brief) */}
        <section className="mx-auto mt-16 max-w-5xl px-4 md:px-6">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="card p-6"><p className="text-xs font-semibold uppercase tracking-wide text-ink/60">Today, per the brief</p>
              <p className="mt-3 text-4xl font-semibold tracking-tight">~9 days</p><p className="mt-1 text-ink/70">to lock a campaign of 12 to 15 creators, one email at a time. About one deal in four closes above the approved rate.</p></div>
            <div className="card border-brand/30 p-6"><p className="text-xs font-semibold uppercase tracking-wide text-brand">The goal</p>
              <p className="mt-3 text-4xl font-semibold tracking-tight text-brand">Within 2 hours</p><p className="mt-1 text-ink/70">of the upload, every creator confirmed or clearly accounted for, and no deal above the approved maximum.</p></div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto mt-20 max-w-6xl scroll-mt-20 px-4 md:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">How it works</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([Icon, t, d], i) => (
              <div key={t} className="card p-5"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-brandbg text-xs font-semibold text-white">{i + 1}</span><Icon className="h-4 w-4 text-brand" /></div><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-sm leading-snug text-ink/70">{d}</p></div>
            ))}
          </div>
        </section>

        {/* Rules */}
        <section id="rules" className="mx-auto mt-20 max-w-5xl scroll-mt-20 px-4 md:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">The rules, in plain English</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-ink/70">Every one of these is enforced in code and covered by tests, so the agent can never talk itself into a bad deal.</p>
          <dl className="mt-8 grid gap-3 md:grid-cols-2">
            {RULES.map(([t, d]) => (
              <div key={t} className="card flex gap-3 p-4"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><div><dt className="font-semibold">{t}</dt><dd className="mt-0.5 text-sm leading-snug text-ink/70">{d}</dd></div></div>
            ))}
          </dl>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto mt-20 max-w-6xl scroll-mt-20 px-4 md:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Built to be trusted</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([Icon, t, d]) => (
              <div key={t} className="card p-5 transition hover:-translate-y-0.5 hover:shadow-lg"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brandbg/10 text-brand"><Icon className="h-[18px] w-[18px]" /></span><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-sm leading-snug text-ink/70">{d}</p></div>
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <section className="mx-auto mt-20 max-w-4xl px-4 pb-20 md:px-6">
          <div className="card relative overflow-hidden px-6 py-12 text-center">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#95D5B2]/40 blur-3xl dark:bg-[#2D6A4F]/30" />
            <div className="relative">
              <h2 className="text-3xl font-semibold tracking-tight">See it in 90 seconds</h2>
              <p className="mx-auto mt-2 max-w-xl text-ink/70">The guided demo plays eight negotiations end to end, from a clean yes to an opt-out, and finishes with the manager&apos;s summary email.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/dashboard?demo=1" className="btn-primary !px-6 !py-3 !text-base"><Play className="h-4 w-4" /> Watch the guided demo</Link>
                <a href="/Glowleaf_Input_Template.xlsx" download className="btn !px-6 !py-3 !text-base"><Download className="h-4 w-4" /> Excel template</a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-ink/[0.08] py-8 text-center text-sm text-ink/60">
        <p className="flex items-center justify-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Glowleaf Outreach · built for Glowleaf Skincare, Mumbai</p>
        <p className="mt-2"><Link className="underline-offset-2 hover:underline" href="/privacy">Privacy</Link> · <Link className="underline-offset-2 hover:underline" href="/terms">Terms</Link> · <Link className="underline-offset-2 hover:underline" href="/dashboard">Dashboard</Link></p>
      </footer>
    </div>
  );
}
