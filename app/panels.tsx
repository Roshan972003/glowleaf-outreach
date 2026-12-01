"use client";
import { useState } from "react";
import { Activity, Check, Eye, Inbox, Mail, MessageSquare, Search, Send, ShieldCheck, Timer, Zap } from "lucide-react";
import type { AuditEntry, Email, Thread } from "../lib/types";
import { Badge, EmailFrame, FeeMeter, LABEL, Modal, ModalHead, Mono, ago, inr, time } from "./ui";

export type Filter = "All" | "Escalated" | "Negotiating" | "Confirmed" | "Closed";
export const FILTERS: Filter[] = ["All", "Escalated", "Negotiating", "Confirmed", "Closed"];
export const inFilter = (f: Filter, t: Thread) => f === "All" || (f === "Escalated" && t.state === "ESCALATED") || (f === "Negotiating" && t.state === "AWAITING_REPLY") || (f === "Confirmed" && t.state === "CONFIRMED") || (f === "Closed" && (t.state === "DECLINED" || t.state === "NO_RESPONSE"));

const WAIT = { manual: 0, "2min": 120_000, "45min": 2_700_000 };
/** What the agent is doing about a creator who hasn't answered, and when it acts next. */
export function chase(t: Thread, timer: keyof typeof WAIT, now: number): string | null {
  if (t.state !== "AWAITING_REPLY" || !t.lastOutAt) return null;
  if (!WAIT[timer]) return "Waiting for a reply (timer is manual)";
  const left = Date.parse(t.lastOutAt) + WAIT[timer] - now;
  const when = left <= 0 ? "any moment" : left < 60_000 ? `${Math.ceil(left / 1000)}s` : `${Math.ceil(left / 60_000)}m`;
  return t.reminder_used ? `Reminder sent · marked NO_RESPONSE in ${when}` : `Waiting for a reply · reminder in ${when}`;
}

export function Pipeline({ all, rows, sel, setSel, filter, setFilter, q, setQ, busy, silence, timer, now }: {
  all: Thread[]; rows: Thread[]; sel: string | null; setSel: (id: string) => void; filter: Filter; setFilter: (f: Filter) => void;
  q: string; setQ: (q: string) => void; busy: boolean; silence: (id: string) => void; timer: keyof typeof WAIT; now: number;
}) {
  const count = (f: Filter) => all.filter((t) => inFilter(f, t)).length;
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink/[0.06] p-3">
        <div className="seg" role="group" aria-label="Filter creators">{FILTERS.map((f) => <button key={f} data-on={filter === f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f} <span className="tabular-nums opacity-50">{count(f)}</span></button>)}</div>
        <label className="ml-auto flex items-center gap-1.5 rounded-full bg-ink/[0.04] px-3 py-1.5 text-xs">
          <Search className="h-3.5 w-3.5 text-ink/60" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search creators" className="w-28 bg-transparent outline-none placeholder:text-ink/60" />
        </label>
      </div>
      <div className="max-h-[620px] overflow-y-auto">
        {rows.length === 0 && <div className="p-10 text-center text-sm text-ink/60">No creators match.</div>}
        {rows.map((t, i) => (
          <div key={t.invite_id} role="button" tabIndex={0} aria-pressed={sel === t.invite_id} aria-label={`${t.creator.name}, ${t.state.replace("_", " ").toLowerCase()}`} onClick={() => setSel(t.invite_id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setSel(t.invite_id); } }} style={{ animationDelay: `${i * 30}ms` }}
            className={`fade-up flex cursor-pointer items-center gap-3 border-b border-ink/[0.04] px-4 py-3 transition hover:bg-ink/[0.02] ${sel === t.invite_id ? "bg-brandbg/[0.05] shadow-[inset_3px_0_0_#1B4332]" : ""}`}>
            <Mono name={t.creator.name} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 truncate text-sm font-medium">{t.creator.name}<span className="rounded-md bg-ink/[0.05] px-1.5 py-0.5 text-[10px] font-normal text-ink/70">{t.creator.niche}</span></p>
              <p className="truncate text-xs text-ink/60">{[t.why, chase(t, timer, now)].filter(Boolean).join(" · ") || `${t.invite_id} · ${t.inv.campaign}`}</p>
            </div>
            <div className="hidden md:block"><FeeMeter t={t} /></div>
            <div className="hidden text-right tabular-nums sm:block">
              <p className="text-sm">{t.agreed_fee != null ? <b className="text-emerald-700 dark:text-emerald-300">{inr(t.agreed_fee)}</b> : inr(t.current_offer)}</p>
              <p className="text-[10px] text-ink/60">{t.agreed_fee != null ? "agreed" : "offer"}</p>
            </div>
            <Badge state={t.state} />
            {t.state === "AWAITING_REPLY"
              ? <button className="btn !px-2.5 !py-1 !text-xs" disabled={busy} onClick={(e) => { e.stopPropagation(); silence(t.invite_id); }} title="Simulate silence" aria-label={`Simulate silence for ${t.creator.name}`}><Timer className="h-3.5 w-3.5" /></button>
              : <span className="w-8" />}
          </div>
        ))}
      </div>
    </div>
  );
}

const Chip = ({ on, label }: { on: boolean; label: string }) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${on ? "bg-brandbg text-white" : "bg-ink/[0.05] text-ink/60"}`}>{label} {on ? "1/1 used" : "0/1"}</span>
);

export function EmailViewer({ e, close }: { e: Email; close: () => void }) {
  const [plain, setPlain] = useState(!e.html);
  return (
    <Modal close={close} wide>
      <ModalHead title={e.subject} close={close}>
        {e.html && <div className="seg ml-2"><button data-on={!plain} aria-pressed={!plain} onClick={() => setPlain(false)}>Designed</button><button data-on={plain} aria-pressed={plain} onClick={() => setPlain(true)}>Plain text</button></div>}
      </ModalHead>
      <div className="p-5">
        <p className="mb-3 text-xs text-ink/65">To <b>{e.to}</b> · {time(e.at)}{e.via === "gmail" && " · sent via Gmail"}</p>
        {plain || !e.html ? <pre className="whitespace-pre-wrap rounded-xl bg-ink/[0.03] p-4 font-sans text-sm leading-relaxed">{e.body}</pre> : <EmailFrame html={e.html} h={620} />}
      </div>
    </Modal>
  );
}

export function ThreadPane({ thread, emails, tab, setTab, audit, feed, live, busy, sendReply, silence, now, text, setText, timer }: {
  thread: Thread | null; emails: Email[]; tab: "thread" | "activity" | "audit" | "sim"; setTab: (t: "thread" | "activity" | "audit" | "sim") => void;
  audit: AuditEntry[]; feed: { id: number; at: string; icon: "out" | "in" | "mgr"; text: string }[]; live: boolean; busy: boolean;
  sendReply: (m: string) => void; silence: () => void; now: number; text: string; setText: (v: string) => void; timer: keyof typeof WAIT;
}) {
  const [open, setOpen] = useState<Email | null>(null);
  const tabs = [["thread", "Thread", Mail], ["activity", "Activity", Activity], ["audit", "Guardrails", ShieldCheck], ["sim", "Simulator", Zap]] as const;
  const QUICK = ["Yes, happy to do it!", "Can you do 12k?", "I'd need ₹20,000", "Hmm, let me think", "Need 3 months exclusivity", "Please don't email me again", "Not interested"];
  return (
    <div className="card flex min-h-[460px] flex-col">
      <div className="flex items-center border-b border-ink/[0.06] p-3">
        <div className="seg overflow-x-auto" role="group" aria-label="Detail view">{tabs.map(([k, l, Icon]) => <button key={k} data-on={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}><span className="inline-flex items-center gap-1"><Icon className="h-3 w-3" />{l}</span></button>)}</div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {tab === "activity" && (feed.length === 0 ? <Empty icon={<Inbox className="h-6 w-6" />} text="Activity appears here as emails go out and replies come in." /> :
          <ol className="relative space-y-3 border-l border-ink/10 pl-5">{feed.map((f) => (
            <li key={f.id} className="fade-up relative text-sm">
              <span className={`absolute -left-[27px] top-0.5 grid h-4 w-4 place-items-center rounded-full text-white ${f.icon === "out" ? "bg-brandbg" : f.icon === "in" ? "bg-amber-500" : "bg-violet-500"}`}>{f.icon === "in" ? <MessageSquare className="h-2.5 w-2.5" /> : f.icon === "out" ? <Send className="h-2.5 w-2.5" /> : <Zap className="h-2.5 w-2.5" />}</span>
              <p className="leading-snug">{f.text}</p><p className="text-[11px] text-ink/60">{ago(f.at, now)}</p>
            </li>))}</ol>)}

        {tab === "audit" && (audit.length === 0 ? <Empty icon={<ShieldCheck className="h-6 w-6" />} text="Every email the scanner or simulator sees is logged here. Anyone not on your Excel roster is ignored." /> :
          <ul className="space-y-2">{audit.map((a) => (
            <li key={a.id} className="fade-up rounded-xl border border-ink/[0.06] p-3 text-xs">
              <p className="flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 font-semibold ${a.kind === "IGNORED" ? "bg-stone-100 dark:bg-stone-500/20 text-stone-600 dark:text-stone-400" : a.kind === "LOCKED" ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"}`}>{a.kind}</span><span className="truncate font-medium">{a.sender}</span><span className="ml-auto tabular-nums text-ink/60">{time(a.at)}</span></p>
              <p className="mt-1 truncate text-ink/75">{a.subject}</p><p className="mt-0.5 text-ink/65">{a.kind === "IGNORED" ? `IGNORED — ${a.detail}` : a.detail}</p>
            </li>))}</ul>)}

        {(tab === "thread" || tab === "sim") && !thread && <Empty icon={<Mail className="h-6 w-6" />} text="Select a creator to see their thread. Use ↑ ↓ to move." />}

        {tab === "thread" && thread && (
          <div className="space-y-3">
            <div className="flex items-center gap-3"><Mono name={thread.creator.name} size={40} /><div className="min-w-0"><p className="truncate font-semibold">{thread.creator.name}</p><p className="truncate text-xs text-ink/60">{thread.creator.email} · {thread.inv.campaign}</p></div><span className="ml-auto"><Badge state={thread.state} /></span></div>
            {thread.why && <div className="rounded-xl bg-brandbg/[0.06] px-3.5 py-2.5 text-sm"><span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand">Agent decision</span>{thread.why}</div>}
            {chase(thread, timer, now) && <p className="flex items-center gap-1.5 text-sm text-amber-700 dark:text-amber-300"><Timer className="h-3.5 w-3.5" />{chase(thread, timer, now)}</p>}
            <FeeMeter t={thread} wide />
            <div className="flex flex-wrap gap-1.5"><Chip on={thread.counter_used} label="Counter" /><Chip on={thread.clarification_used} label="Clarification" /><Chip on={thread.reminder_used} label="Reminder" />{thread.do_not_contact && <span className="rounded-full bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">Do not contact</span>}</div>
            <div className="space-y-2.5 pt-1">
              {emails.map((e) => (
                <div key={e.id} className={`fade-up max-w-[94%] rounded-2xl px-4 py-3 text-sm ${e.direction === "out" ? "ml-auto bg-brandbg text-white" : "bg-ink/[0.05]"}`}>
                  <p className={`text-[11px] font-semibold ${e.direction === "out" ? "text-white/85" : "text-ink/65"}`}>{e.subject}</p>
                  {e.direction === "out" ? <p className="mt-1 line-clamp-3 leading-snug text-white/90">{e.body.split("\n\n")[1]}</p> : <p className="mt-1 whitespace-pre-wrap leading-snug">{e.body}</p>}
                  <p className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] tabular-nums ${e.direction === "out" ? "text-white/75" : "text-ink/60"}`}>
                    {time(e.at)} · {e.direction === "out" ? "sent" : "received"}{e.via === "gmail" && " via Gmail"}{e.smtp === "failed" && <span className="text-rose-300">✗ {e.smtpError}</span>}
                    {e.stateAfter && e.direction === "out" && <span className="rounded bg-white/15 px-1.5 py-0.5">→ {LABEL[e.stateAfter]}</span>}
                    {e.direction === "out" && <button className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 font-medium text-white hover:bg-white/25" onClick={() => setOpen(e)}><Eye className="h-3 w-3" />View email</button>}
                  </p>
                </div>))}
            </div>
            {thread.state !== "AWAITING_REPLY" && <p className="flex items-center gap-1.5 pt-1 text-xs text-ink/60"><Check className="h-3.5 w-3.5" /> Thread locked. Further replies are logged but never answered.</p>}
          </div>
        )}

        {tab === "sim" && thread && (
          <div>
            <p className="mb-3 text-xs text-ink/70">Reply as <b>{thread.creator.name}</b> to test any branch instantly. {live && <span className="text-amber-700 dark:text-amber-300">Live mode: the response will really be emailed to this creator.</span>}</p>
            {thread.state !== "AWAITING_REPLY" ? <p className="text-sm text-ink/60">Thread is locked ({LABEL[thread.state]}).</p> : (
              <>
                <div className="mb-3 flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} disabled={busy} onClick={() => sendReply(q)} className="btn !px-2.5 !py-1 !text-xs">{q}</button>)}</div>
                <div className="flex gap-2">
                  <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendReply(text)} placeholder="Type the creator's reply…" className="flex-1 rounded-full border border-ink/10 px-4 py-2 text-sm outline-none focus:border-brand" />
                  <button className="btn-primary" aria-label="Send reply" disabled={busy} onClick={() => sendReply(text)}><Send className="h-4 w-4" /></button>
                  <button className="btn" disabled={busy} onClick={silence} title="Simulate no reply" aria-label="Simulate no reply"><Timer className="h-4 w-4" /></button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {open && <EmailViewer e={open} close={() => setOpen(null)} />}
    </div>
  );
}

const Empty = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="grid place-items-center gap-2 py-14 text-center text-sm text-ink/60"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink/[0.04]">{icon}</span><p className="max-w-[260px]">{text}</p></div>
);
