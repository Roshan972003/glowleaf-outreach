"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bell, Check, Command, Copy, Cpu, Download, FileWarning, Leaf, LogOut, Mail, RefreshCw, Search, Send, Settings, ShieldCheck, Sparkles, Timer, Upload, Users, X } from "lucide-react";
import type { AuditEntry, Batch, Email, State, Thread, ValidationError } from "../lib/types";

interface GoogleState { connected: boolean; email: string; client_id: string; has_secret: boolean; redirect_uri: string }
interface AppState {
  batch: Batch | null; emails: Email[]; settings: Record<string, string | number | boolean>; llm: boolean;
  mode: "live" | "sim"; silence: "manual" | "2min" | "45min"; google: GoogleState; audit: AuditEntry[]; ignoredCount: number;
}

const SLA_MS = 2 * 3600_000;
const inr = (n: number | null) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`);
const LABEL: Record<State, string> = { AWAITING_REPLY: "Negotiating", CONFIRMED: "Confirmed", DECLINED: "Declined", NO_RESPONSE: "No response", ESCALATED: "Escalated" };
const TONE: Record<State, string> = { AWAITING_REPLY: "bg-amber-50 text-amber-700", CONFIRMED: "bg-emerald-50 text-emerald-700", DECLINED: "bg-rose-50 text-rose-700", NO_RESPONSE: "bg-black/5 text-black/60", ESCALATED: "bg-violet-50 text-violet-700" };
const FILTERS = ["All", "Escalated", "Negotiating", "Confirmed", "Closed"] as const;
type Filter = (typeof FILTERS)[number];
const inFilter = (f: Filter, t: Thread) => f === "All" || (f === "Escalated" && t.state === "ESCALATED") || (f === "Negotiating" && t.state === "AWAITING_REPLY") || (f === "Confirmed" && t.state === "CONFIRMED") || (f === "Closed" && (t.state === "DECLINED" || t.state === "NO_RESPONSE"));
const QUICK = ["Yes, happy to do it!", "Can you do 12k?", "I'd need ₹20,000", "Hmm, let me think", "Need 3 months exclusivity", "Please don't email me again", "Not interested"];
const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

async function post(url: string, body?: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  return r.json();
}

/** 5s ticker in a Web Worker (not throttled in background tabs like setInterval); setInterval fallback. */
function useTicker(active: boolean, fn: () => void) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    if (!active) return;
    let w: Worker | undefined, id: ReturnType<typeof setInterval> | undefined, url = "";
    try {
      url = URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),5000)"], { type: "text/javascript" }));
      w = new Worker(url); w.onmessage = () => ref.current();
    } catch { id = setInterval(() => ref.current(), 5000); }
    return () => { w?.terminate(); if (id) clearInterval(id); if (url) URL.revokeObjectURL(url); };
  }, [active]);
}

function Ring({ pct }: { pct: number }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0 -rotate-90">
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(0,0,0,0.06)" strokeWidth="7" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="#1B4332" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset .6s ease" }} />
    </svg>
  );
}

const Mono = ({ name }: { name: string }) => {
  const hue = [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
  return <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: `hsl(${hue} 35% 38%)` }}>{name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>;
};

export default function Page() {
  const [s, setS] = useState<AppState | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [tab, setTab] = useState<"thread" | "audit" | "sim">("thread");
  const [campaign, setCampaign] = useState("all");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [outbox, setOutbox] = useState(false);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [syncErr, setSyncErr] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [banner, setBanner] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const syncingRef = useRef(false);

  const load = useCallback(async () => setS(await (await fetch("/api/state")).json()), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  const live = !!s?.google.connected && s.mode === "live";
  const timerOn = !!s && s.silence !== "manual";
  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true; setSyncing(true);
    try {
      const r = await post("/api/inbox/sync");
      if (r.ok) { setLastSync(r.at); setSyncErr(""); } else setSyncErr(r.error || "scan failed");
      await load();
    } catch { setSyncErr("scan failed"); } finally { syncingRef.current = false; setSyncing(false); }
  }, [load]);
  useTicker(live || timerOn, sync);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search), a = q.get("auth");
    if (a === "missing") { setDrawer(true); setBanner("Enter your Google Client ID and Secret first, then click Connect Gmail again."); }
    if (a === "error") setBanner(`Gmail connection failed: ${q.get("msg") || "unknown error"}`);
    if (a === "ok") setBanner("Gmail connected. Live Gmail Mode is on.");
    if (a) window.history.replaceState({}, "", "/");
  }, []);

  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); await load(); } finally { setBusy(false); } };
  const upload = (kind?: "demo" | "broken", f?: File) => {
    if (live && !window.confirm("Live Gmail Mode: this will send REAL emails to every creator in the workbook. Continue?")) return;
    return run(async () => {
      const fd = new FormData(); if (f) fd.append("file", f); if (kind) fd.append("kind", kind);
      await fetch("/api/upload", { method: "POST", body: fd });
      setSel(null); setCampaign("all"); setFilter("All");
    });
  };

  const b = s?.batch;
  const all = b?.threads ?? [];
  const campaigns = useMemo(() => [...new Set(all.map((t) => t.inv.campaign))], [all]);
  const scoped = all.filter((t) => campaign === "all" || t.inv.campaign === campaign);
  const rows = scoped.filter((t) => inFilter(filter, t));
  const thread = all.find((t) => t.invite_id === sel) ?? null;
  const emails = (s?.emails ?? []).filter((e) => thread && e.invite_id === thread.invite_id && e.subject !== "Creator outreach summary" && !e.subject.startsWith("ESCALATION"));
  const mgrMail = (s?.emails ?? []).filter((e) => e.subject.startsWith("ESCALATION") || e.subject === "Creator outreach summary");
  const summaryMail = mgrMail.find((e) => e.subject === "Creator outreach summary");

  const n = (st: State) => scoped.filter((t) => t.state === st).length;
  const resolved = scoped.filter((t) => t.state !== "AWAITING_REPLY").length;
  const confirmed = scoped.filter((t) => t.state === "CONFIRMED");
  const spend = confirmed.reduce((a, t) => a + (t.agreed_fee ?? 0), 0);
  const saved = confirmed.reduce((a, t) => a + (t.creator.max_fee - (t.agreed_fee ?? 0)), 0);
  const slaLeft = b ? Date.parse(b.createdAt) + SLA_MS - now : SLA_MS;
  const done = !!b && b.status === "ACTIVE" && resolved === scoped.length && scoped.length > 0;

  const sendReply = (msg: string) => { if (!thread || !msg.trim()) return; setText(""); run(() => post("/api/reply", { invite_id: thread.invite_id, text: msg })); };
  const silence = (id?: string) => run(() => post("/api/silence", id ? { invite_id: id } : {}));

  // ⌘K palette, ↑/↓ list navigation
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); return; }
      if (e.key === "Escape") { setPalette(false); setDrawer(false); setOutbox(false); return; }
      const el = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || (e.key !== "ArrowDown" && e.key !== "ArrowUp") || !rows.length) return;
      e.preventDefault();
      const i = rows.findIndex((t) => t.invite_id === sel);
      setSel(rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))].invite_id);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const commands = [
    { label: "Upload .xlsx", icon: Upload, run: () => file.current?.click() },
    { label: "Download Template", icon: Download, run: () => (window.location.href = "/Glowleaf_Input_Template.xlsx") },
    { label: "Load 6-Creator Demo", icon: Users, run: () => upload("demo") },
    { label: "Test Broken Excel (fail-fast demo)", icon: FileWarning, run: () => upload("broken") },
    { label: "Run with sample template", icon: Sparkles, run: () => upload() },
    { label: "Simulate silence (all waiting)", icon: Timer, run: () => silence() },
    { label: "Open Manager Outbox", icon: Bell, run: () => setOutbox(true) },
    { label: "Settings & Google OAuth", icon: Settings, run: () => setDrawer(true) },
  ];

  return (
    <div className="min-h-screen pb-12">
      <input ref={file} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(undefined, f); e.target.value = ""; }} />

      <nav className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-4 py-2.5 md:px-6">
          <div className="mr-1 flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#1B4332] text-white"><Leaf className="h-4 w-4" /></span>
            <span className="text-[15px] font-semibold tracking-tight">Glowleaf Skincare</span>
          </div>
          {campaigns.length > 0 && (
            <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className="pill cursor-pointer appearance-none pr-4 font-medium">
              <option value="all">All campaigns</option>
              {campaigns.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          <span className="mx-auto" />
          {s?.google.connected ? (
            <>
              <span className="pill border-emerald-200 bg-emerald-50 font-medium text-emerald-800 shadow-[0_0_14px_rgba(52,199,89,.35)]">
                <span className="relative flex h-2 w-2"><span className={`${live ? "animate-ping" : ""} absolute h-2 w-2 rounded-full bg-emerald-500 opacity-70`} /><span className="h-2 w-2 rounded-full bg-emerald-500" /></span>
                Gmail {live ? "Live" : "Connected · Simulator"} · {s.google.email}
              </span>
              <span className="pill border-[#1B4332]/20 text-[#1B4332]"><ShieldCheck className="h-3.5 w-3.5" /> Guardrail Shield: Excel-Only Allowlist Active</span>
            </>
          ) : <button className="btn-primary" onClick={() => (window.location.href = "/api/auth/google")}>Connect Gmail</button>}
          {b?.status === "ACTIVE" && <span className={`pill ${slaLeft < 0 && !done ? "border-rose-200 text-rose-700" : ""}`} title="Time left in the 2-hour resolution SLA"><Timer className="h-3.5 w-3.5" />{done ? "SLA met" : slaLeft < 0 ? "SLA breached" : `SLA ${hms(slaLeft)}`}</span>}
          <span className="pill" title="Cumulative LLM tokens used for this campaign"><Cpu className="h-3.5 w-3.5" /> {b?.tokens ?? 0} tokens{!s?.llm && " · AI off"}</span>
          <button className="btn" onClick={() => setOutbox(true)}><Bell className="h-4 w-4" />{mgrMail.length > 0 && <span className="rounded-full bg-[#1B4332] px-1.5 text-[11px] text-white">{mgrMail.length}</span>}</button>
          <button className="btn" onClick={() => setPalette(true)}><Command className="h-4 w-4" />K</button>
          <button className="btn" onClick={() => setDrawer(true)} aria-label="Settings"><Settings className="h-4 w-4" /></button>
        </div>
      </nav>

      <main className="mx-auto max-w-[1400px] px-4 pt-4 md:px-6">
        {banner && <p className="card mb-3 flex items-center px-4 py-2.5 text-sm">{banner}<button className="ml-auto" onClick={() => setBanner("")}><X className="h-4 w-4" /></button></p>}
        {(live || timerOn) && (
          <p className="mb-3 flex flex-wrap items-center gap-3 text-xs text-black/60">
            <span className={`h-2 w-2 rounded-full ${syncErr ? "bg-rose-500" : "animate-pulse bg-emerald-500"}`} />
            {live ? <>Autonomous Scanner Active · Checking every 5s{lastSync ? ` · last ${Math.max(0, Math.round((now - lastSync) / 1000))}s ago` : ""}</> : <>Silence timer active ({s?.silence === "2min" ? "2 min" : "45 min"})</>}
            {syncErr && <span className="text-rose-600">{syncErr}</span>}
            <button className="btn !py-1 !text-xs" disabled={syncing} onClick={sync}><RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} /> Scan Now</button>
          </p>
        )}

        {b?.status === "ABORTED" && <ErrorPanel errors={b.errors} />}

        {!b && (
          <div className="card mx-auto mt-10 max-w-2xl p-10 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#1B4332] text-white"><Leaf className="h-6 w-6" /></span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">Creator outreach, on autopilot.</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-black/60">Upload your workbook. Every row is validated first, then each creator is emailed and negotiated with — only creators on your Excel roster, ever.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button className="btn-primary" onClick={() => file.current?.click()}><Upload className="h-4 w-4" /> Upload .xlsx</button>
              <button className="btn" onClick={() => upload("demo")}><Users className="h-4 w-4" /> Load 6-Creator Demo</button>
              <button className="btn" onClick={() => upload("broken")}><FileWarning className="h-4 w-4" /> Test Broken Excel</button>
              <a className="btn" href="/Glowleaf_Input_Template.xlsx" download><Download className="h-4 w-4" /> Template</a>
            </div>
            <p className="mt-4 text-xs text-black/40">Tip: press ⌘K for all actions.</p>
          </div>
        )}

        {b?.status === "ACTIVE" && (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="card flex items-center gap-4 p-4">
                <div className="relative"><Ring pct={scoped.length ? resolved / scoped.length : 0} /><span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">{scoped.length ? Math.round((resolved / scoped.length) * 100) : 0}%</span></div>
                <div><p className="text-xs font-medium text-black/50">Resolution Velocity</p><p className="text-2xl font-semibold tabular-nums">{resolved}<span className="text-base text-black/40"> / {scoped.length}</span></p><p className="text-xs text-black/50 tabular-nums">{done ? "All creators resolved" : slaLeft < 0 ? "SLA breached" : `${hms(slaLeft)} left on SLA`}</p></div>
              </div>
              <div className="card p-4">
                <p className="text-xs font-medium text-black/50">Confirmed Deals</p>
                <p className="text-2xl font-semibold tabular-nums">{confirmed.length}<span className="ml-2 text-base font-normal text-black/50">{inr(spend)}</span></p>
                <p className="text-xs text-emerald-700 tabular-nums">{inr(saved)} saved below max fee</p>
              </div>
              <button className="card p-4 text-left transition hover:bg-violet-50/40" onClick={() => { setFilter("Escalated"); const t = scoped.find((x) => x.state === "ESCALATED"); if (t) setSel(t.invite_id); else setOutbox(true); }}>
                <p className="text-xs font-medium text-black/50">Manager Escalations</p>
                <p className="text-2xl font-semibold tabular-nums text-violet-700">{n("ESCALATED")}</p>
                <p className="truncate text-xs text-black/50">{scoped.filter((t) => t.state === "ESCALATED").map((t) => `ESCALATION [${t.invite_id}]`).join(" · ") || "Nothing needs you"}</p>
              </button>
              <div className="card p-4">
                <p className="text-xs font-medium text-black/50">Closed &amp; Guardrails</p>
                <p className="text-2xl font-semibold tabular-nums">{n("DECLINED")}<span className="text-sm font-normal text-black/50"> declined</span> · {n("NO_RESPONSE")}<span className="text-sm font-normal text-black/50"> silent</span></p>
                <p className="flex items-center gap-1 text-xs text-[#1B4332] tabular-nums"><ShieldCheck className="h-3.5 w-3.5" />{s?.ignoredCount ?? 0} non-Excel emails ignored</p>
              </div>
            </section>

            <section className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
              <div className="card overflow-hidden">
                <div className="flex items-center gap-1 border-b border-black/[0.06] p-3">
                  <div className="flex rounded-full bg-black/[0.05] p-0.5">
                    {FILTERS.map((f) => <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${filter === f ? "bg-white shadow-sm" : "text-black/55"}`}>{f}</button>)}
                  </div>
                  <span className="ml-auto hidden text-[11px] text-black/40 sm:block">↑ ↓ to navigate</span>
                </div>
                <div className="max-h-[560px] overflow-y-auto">
                  {rows.length === 0 && <p className="p-8 text-center text-sm text-black/40">No creators in this view.</p>}
                  {rows.map((t) => (
                    <div key={t.invite_id} onClick={() => setSel(t.invite_id)} className={`flex cursor-pointer items-center gap-3 border-b border-black/[0.04] px-4 py-3 transition hover:bg-black/[0.02] ${sel === t.invite_id ? "bg-[#1B4332]/[0.05]" : ""}`}>
                      <Mono name={t.creator.name} />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 truncate text-sm font-medium">{t.creator.name}<span className="rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-normal text-black/55">{t.creator.niche}</span></p>
                        <p className="truncate text-xs text-black/45 tabular-nums">{t.invite_id} · {inr(t.creator.standard_fee)} – {inr(t.creator.max_fee)}</p>
                      </div>
                      <div className="hidden text-right sm:block">
                        <p className="text-sm tabular-nums">{t.agreed_fee != null ? <b className="text-emerald-700">{inr(t.agreed_fee)}</b> : inr(t.current_offer)}</p>
                        <p className="text-[10px] text-black/40">{t.agreed_fee != null ? "agreed" : "current offer"}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[t.state]}`}>{LABEL[t.state]}</span>
                      {t.state === "AWAITING_REPLY"
                        ? <button className="btn !px-2.5 !py-1 !text-xs" disabled={busy} onClick={(e) => { e.stopPropagation(); silence(t.invite_id); }} title="Simulate silence"><Timer className="h-3.5 w-3.5" /><span className="hidden xl:inline">Simulate Silence</span></button>
                        : <span className="w-7" />}
                    </div>
                  ))}
                </div>
              </div>

              <div className="card flex min-h-[420px] flex-col">
                <div className="flex items-center border-b border-black/[0.06] p-3">
                  <div className="flex rounded-full bg-black/[0.05] p-0.5">
                    {([["thread", "Email Thread"], ["audit", "Guardrail Audit"], ["sim", "Quick Reply Simulator"]] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${tab === k ? "bg-white shadow-sm" : "text-black/55"}`}>{l}</button>)}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                  {tab === "audit" ? <Audit entries={s?.audit ?? []} /> : !thread ? <p className="py-16 text-center text-sm text-black/40">Select a creator to see their thread.</p> : tab === "thread" ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4 text-[#1B4332]" /><b>{thread.creator.name}</b><span className="text-black/45">{thread.creator.email}</span><span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[thread.state]}`}>{LABEL[thread.state]}</span></div>
                      {emails.map((e) => (
                        <div key={e.id} className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm ${e.direction === "out" ? "ml-auto bg-[#1B4332] text-white" : "bg-black/[0.05]"}`}>
                          <p className={`text-[11px] font-semibold ${e.direction === "out" ? "text-white/70" : "text-black/50"}`}>{e.subject}</p>
                          <pre className="mt-1 whitespace-pre-wrap font-sans leading-snug">{e.body}</pre>
                          <p className={`mt-1.5 flex flex-wrap items-center gap-x-2 text-[10px] tabular-nums ${e.direction === "out" ? "text-white/60" : "text-black/40"}`}>
                            {time(e.at)} · {e.direction === "out" ? "sent" : "received"}{e.via === "gmail" && " via Gmail"}{e.smtp === "failed" && <span className="text-rose-300">✗ {e.smtpError}</span>}
                            {e.stateAfter && e.direction === "out" && <span className="rounded bg-white/15 px-1.5 py-0.5">→ {LABEL[e.stateAfter]}</span>}
                          </p>
                        </div>
                      ))}
                      {thread.state !== "AWAITING_REPLY" && <p className="flex items-center gap-1.5 pt-1 text-xs text-black/45"><Check className="h-3.5 w-3.5" /> Thread locked — further replies are logged but never answered.</p>}
                    </div>
                  ) : (
                    <div>
                      <p className="mb-3 text-xs text-black/55">Reply as <b>{thread.creator.name}</b> for instant testing. {live && <span className="text-amber-700">Live mode: the response will really be emailed to this creator.</span>}</p>
                      {thread.state !== "AWAITING_REPLY" ? <p className="text-sm text-black/45">Thread is locked ({LABEL[thread.state]}).</p> : (
                        <>
                          <div className="mb-3 flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} disabled={busy} onClick={() => sendReply(q)} className="btn !px-2.5 !py-1 !text-xs">{q}</button>)}</div>
                          <div className="flex gap-2">
                            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendReply(text)} placeholder="Type the creator's reply…" className="flex-1 rounded-full border border-black/10 px-4 py-2 text-sm outline-none focus:border-[#1B4332]" />
                            <button className="btn-primary" disabled={busy} onClick={() => sendReply(text)}><Send className="h-4 w-4" /></button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {palette && <Palette commands={commands} close={() => setPalette(false)} />}
      {outbox && <Outbox mail={mgrMail} summary={summaryMail} close={() => setOutbox(false)} />}
      {drawer && s && <Drawer s={s} live={live} close={() => setDrawer(false)} reload={load} run={run} />}
    </div>
  );
}

function ErrorPanel({ errors }: { errors: ValidationError[] }) {
  return (
    <section className="card mb-4 border-rose-200 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-rose-700"><AlertTriangle className="h-5 w-5" /> Validation failed — no emails were sent ({errors.length} issue{errors.length > 1 ? "s" : ""})</h2>
      <table className="mt-3 w-full text-sm"><thead className="text-left text-xs uppercase text-black/45"><tr><th className="py-1 pr-3">Sheet</th><th className="pr-3">Row</th><th className="pr-3">Field</th><th>Problem</th></tr></thead>
        <tbody>{errors.map((e, i) => <tr key={i} className="border-t border-black/[0.06]"><td className="py-1.5 pr-3">{e.sheet}</td><td className="pr-3 tabular-nums">{e.row ?? "—"}</td><td className="pr-3 font-mono text-xs">{e.field}</td><td>{e.message}</td></tr>)}</tbody></table>
      <p className="mt-3 text-xs text-black/50">Fix the workbook and upload it again. Nothing is sent until every check passes.</p>
    </section>
  );
}

const AUDIT_TONE = { IGNORED: "bg-black/5 text-black/60", VERIFIED: "bg-emerald-50 text-emerald-700", LOCKED: "bg-amber-50 text-amber-700" };
function Audit({ entries }: { entries: AuditEntry[] }) {
  if (!entries.length) return <p className="py-16 text-center text-sm text-black/40">No inbox activity yet. Every email the scanner sees is logged here.</p>;
  return (
    <ul className="space-y-2">
      {entries.map((a) => (
        <li key={a.id} className="rounded-xl border border-black/[0.06] p-3 text-xs">
          <p className="flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 font-semibold ${AUDIT_TONE[a.kind]}`}>{a.kind === "IGNORED" ? "IGNORED" : a.kind === "LOCKED" ? "LOCKED" : "VERIFIED"}</span><span className="truncate font-medium">{a.sender}</span><span className="ml-auto tabular-nums text-black/40">{time(a.at)}</span></p>
          <p className="mt-1 truncate text-black/60">{a.subject}</p>
          <p className="mt-0.5 text-black/50">{a.kind === "IGNORED" ? `IGNORED — ${a.detail}` : a.detail}</p>
        </li>
      ))}
    </ul>
  );
}

function Modal({ children, close, side }: { children: React.ReactNode; close: () => void; side?: boolean }) {
  return (
    <div className={`fixed inset-0 z-40 flex bg-black/25 backdrop-blur-sm ${side ? "justify-end" : "items-start justify-center p-4 pt-[12vh]"}`} onClick={close}>
      <div className={`overflow-y-auto bg-white shadow-2xl ${side ? "h-full w-full max-w-md p-5" : "max-h-[75vh] w-full max-w-lg rounded-2xl"}`} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

function Palette({ commands, close }: { commands: { label: string; icon: React.ElementType; run: () => void }[]; close: () => void }) {
  const [q, setQ] = useState(""), [i, setI] = useState(0);
  const list = commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  const go = (c?: (typeof list)[number]) => { if (c) { close(); c.run(); } };
  return (
    <Modal close={close}>
      <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3"><Search className="h-4 w-4 text-black/40" />
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Type a command…" className="flex-1 bg-transparent text-sm outline-none"
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); } if (e.key === "Enter") go(list[i]); }} /></div>
      <ul className="p-2">{list.map((c, k) => <li key={c.label}><button onMouseEnter={() => setI(k)} onClick={() => go(c)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${k === i ? "bg-[#1B4332]/[0.07]" : ""}`}><c.icon className="h-4 w-4 text-[#1B4332]" />{c.label}</button></li>)}</ul>
    </Modal>
  );
}

function Outbox({ mail, summary, close }: { mail: Email[]; summary?: Email; close: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Modal close={close}>
      <div className="flex items-center border-b border-black/[0.06] px-5 py-3"><h2 className="font-semibold">Manager Outbox</h2><button className="ml-auto" onClick={close}><X className="h-4 w-4" /></button></div>
      <div className="space-y-3 p-5">
        {mail.length === 0 && <p className="py-6 text-center text-sm text-black/40">No escalations yet. The summary is sent automatically once every invitation is resolved.</p>}
        {mail.map((e) => (
          <div key={e.id} className="rounded-xl bg-black/[0.03] p-3 text-sm">
            <p className="flex justify-between gap-2 font-semibold"><span>{e.subject}</span><span className="text-xs font-normal text-black/40">to {e.to}</span></p>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-xs text-black/70">{e.body}</pre>
            {e === summary && <button className="btn mt-2 !py-1 !text-xs" onClick={() => { navigator.clipboard?.writeText(e.body); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy Summary"}</button>}
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Drawer({ s, live, close, reload, run }: { s: AppState; live: boolean; close: () => void; reload: () => Promise<void>; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const g = s.google;
  const [f, setF] = useState({ host: "", port: 587, secure: false, user: "", pass: "", from: "", ...s.settings, google_client_id: g.client_id, google_client_secret: g.has_secret ? "••••••" : "" });
  const set = (k: string, v: string | number | boolean) => setF({ ...f, [k]: v });
  const inp = "w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-[#1B4332]";
  return (
    <Modal side close={close}>
      <div className="mb-4 flex items-center"><h2 className="text-lg font-semibold">Settings</h2><button className="ml-auto" onClick={close}><X className="h-4 w-4" /></button></div>

      <h3 className="mb-2 text-sm font-semibold">Google account</h3>
      {g.connected ? (
        <div className="mb-3 space-y-2 text-sm">
          <p className="flex items-center gap-2">Connected as <b>{g.email}</b><button className="btn ml-auto !py-1 !text-xs" onClick={() => run(() => post("/api/auth/google/disconnect"))}><LogOut className="h-3.5 w-3.5" /> Disconnect</button></p>
          <p className="flex items-center gap-2">Delivery mode
            <span className="ml-auto flex rounded-full bg-black/[0.05] p-0.5">{(["live", "sim"] as const).map((m) => <button key={m} onClick={() => run(() => post("/api/mode", { mode: m }))} className={`rounded-full px-3 py-1 text-xs font-medium ${(live ? "live" : "sim") === m ? "bg-white shadow-sm" : "text-black/55"}`}>{m === "live" ? "Live Gmail" : "Simulator"}</button>)}</span></p>
        </div>
      ) : <button className="btn-primary mb-3" onClick={() => (window.location.href = "/api/auth/google")}>Connect Gmail</button>}
      <div className="space-y-2">
        <input className={inp} placeholder="Google Client ID" value={f.google_client_id} onChange={(e) => set("google_client_id", e.target.value)} />
        <input className={inp} placeholder="Google Client Secret" type="password" value={f.google_client_secret} onChange={(e) => set("google_client_secret", e.target.value)} />
        <p className="text-xs text-black/50">Authorized redirect URI to add in Google Cloud: <code className="break-all text-black/70">{g.redirect_uri}</code></p>
      </div>

      <h3 className="mb-2 mt-5 text-sm font-semibold">Silence timer</h3>
      <select value={s.silence} onChange={(e) => run(() => post("/api/mode", { silence: e.target.value }))} className={inp}>
        <option value="manual">Manual Only</option><option value="2min">2-Min Live Demo Timer</option><option value="45min">45-Min Production SLA Timer</option>
      </select>

      <h3 className="mb-1 mt-5 text-sm font-semibold">SMTP (optional, Simulator mode only)</h3>
      <div className="space-y-2">
        <input className={inp} placeholder="SMTP host" value={String(f.host)} onChange={(e) => set("host", e.target.value)} />
        <div className="flex gap-2"><input className={inp} placeholder="Port" type="number" value={Number(f.port)} onChange={(e) => set("port", e.target.value)} /><label className="flex items-center gap-1 whitespace-nowrap text-sm"><input type="checkbox" checked={!!f.secure} onChange={(e) => set("secure", e.target.checked)} /> SSL</label></div>
        <input className={inp} placeholder="Username" value={String(f.user)} onChange={(e) => set("user", e.target.value)} />
        <input className={inp} placeholder="Password" type="password" value={String(f.pass)} onChange={(e) => set("pass", e.target.value)} />
        <input className={inp} placeholder="From address" value={String(f.from)} onChange={(e) => set("from", e.target.value)} />
      </div>
      <button className="btn-primary mt-5 w-full justify-center" onClick={async () => { await post("/api/settings", f); await reload(); close(); }}>Save</button>
      <p className="mt-3 text-xs text-black/40">Credentials are stored server-side in the app datastore, never in the browser.</p>
    </Modal>
  );
}
