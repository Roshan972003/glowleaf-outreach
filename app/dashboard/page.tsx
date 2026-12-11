"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Bell, Bot, Command, Cpu, Download, FileDown, FileWarning, Gauge, Keyboard, Layers, Leaf, Lock, Mail, Play, RefreshCw, Settings, RotateCcw, ShieldCheck, Sparkles, Sun, Timer, Trophy, Upload, Users, Wallet, Zap } from "lucide-react";
import type { State, ValidationError } from "../../lib/types";
import { DemoDirector, useDemo } from "../demo";
import { ThreadPane, Pipeline, inFilter, type Filter } from "../panels";
import { Drawer, EmailImport, EmailStudio, Outbox, Palette, Preflight, Shortcuts, type ImportValues } from "../studio";
import { AppState, Confetti, CountUp, DOT, LABEL, Ring, ThemeToggle, Toasts, ago, hms, inr, post, useTheme, useToasts } from "../ui";

/** 5s ticker in a Web Worker (not throttled in background tabs like setInterval); setInterval fallback. */
function useTicker(active: boolean, fn: () => void) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    if (!active) return;
    let w: Worker | undefined, id: ReturnType<typeof setInterval> | undefined, url = "";
    try { url = URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),5000)"], { type: "text/javascript" })); w = new Worker(url); w.onmessage = () => ref.current(); }
    catch { id = setInterval(() => ref.current(), 5000); }
    return () => { w?.terminate(); if (id) clearInterval(id); if (url) URL.revokeObjectURL(url); };
  }, [active]);
}

const SLA_MS = 2 * 3600_000;
type Tab = "thread" | "activity" | "audit" | "sim";

export default function Page() {
  const [s, setS] = useState<AppState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [tab, setTab] = useState<Tab>("thread");
  const [campaign, setCampaign] = useState("all");
  const [q, setQ] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<null | "drawer" | "palette" | "outbox" | "studio" | "help">(null);
  const [imp, setImp] = useState<null | { file: File; emails: string[]; errors: ValidationError[] }>(null);
  const [pre, setPre] = useState<null | { file: File; rows: never[] }>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [syncErr, setSyncErr] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [banner, setBanner] = useState("");
  const [confetti, setConfetti] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const syncingRef = useRef(false);
  const { toasts, push } = useToasts();
  const theme = useTheme();

  const batchSel = useRef<string | null>(null);            // which upload (campaign) is on screen; null = the newest
  const [, setBatchTick] = useState(0);
  const pickBatch = useCallback((id: string | null) => { batchSel.current = id; setBatchTick((n) => n + 1); }, []);
  const load = useCallback(async () => { setS(await (await fetch(`/api/state${batchSel.current ? `?batch=${batchSel.current}` : ""}`)).json()); setLoaded(true); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  const live = !!s?.google.connected && s.mode === "live";
  const timerOn = !!s && s.silence !== "manual";
  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true; setSyncing(true);
    try { const r = await post("/api/inbox/sync"); if (r.ok) { setLastSync(r.at); setSyncErr(""); } else setSyncErr(r.error || "scan failed"); await load(); }
    catch { setSyncErr("scan failed"); } finally { syncingRef.current = false; setSyncing(false); }
  }, [load]);
  useTicker(live || timerOn, sync);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search), a = p.get("auth");
    if (a === "missing") { setModal("drawer"); setBanner("Enter your Google Client ID and Secret first, then click Connect Gmail again."); }
    if (a === "error") setBanner(`Gmail connection failed: ${p.get("msg") || "unknown error"}`);
    if (a === "ok") push("ok", "Gmail connected. Live Gmail Mode is on.");
    if (a) window.history.replaceState({}, "", "/dashboard");
  }, [push]);

  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); await load(); } finally { setBusy(false); } };

  // ---- derived data
  const b = s?.batch;
  const all = useMemo(() => b?.threads ?? [], [b]);
  const campaigns = useMemo(() => [...new Set(all.map((t) => t.inv.campaign))], [all]);
  const scoped = all.filter((t) => campaign === "all" || t.inv.campaign === campaign);
  const rows = scoped.filter((t) => inFilter(filter, t) && (!q || `${t.creator.name} ${t.creator.niche} ${t.invite_id}`.toLowerCase().includes(q.toLowerCase())));
  const thread = all.find((t) => t.invite_id === sel) ?? null;
  const emails = (s?.emails ?? []).filter((e) => thread && e.invite_id === thread.invite_id && e.subject !== "Creator outreach summary" && !e.subject.startsWith("ESCALATION"));
  const mgrMail = (s?.emails ?? []).filter((e) => e.subject.startsWith("ESCALATION") || e.subject === "Creator outreach summary");
  const nameOf = (inv: string | null) => all.find((t) => t.invite_id === inv)?.creator.name ?? inv ?? "";
  const feed = [...(s?.emails ?? [])].reverse().slice(0, 60).map((e) => ({
    id: e.id, at: e.at,
    icon: (e.subject.startsWith("ESCALATION") || e.subject === "Creator outreach summary" ? "mgr" : e.direction) as "out" | "in" | "mgr",
    text: e.subject === "Creator outreach summary" ? "Summary sent to the manager" : e.subject.startsWith("ESCALATION") ? `Escalation sent to manager for ${e.invite_id} (${nameOf(e.invite_id)})`
      : e.direction === "in" ? `${nameOf(e.invite_id)} replied: “${e.body.slice(0, 90)}”` : `Emailed ${nameOf(e.invite_id)}${e.stateAfter ? ` → ${LABEL[e.stateAfter]}` : ""}`,
  }));

  const n = (st: State) => scoped.filter((t) => t.state === st).length;
  const resolved = scoped.filter((t) => t.state !== "AWAITING_REPLY").length;
  const confirmed = scoped.filter((t) => t.state === "CONFIRMED");
  const spend = confirmed.reduce((a, t) => a + (t.agreed_fee ?? 0), 0);
  const saved = confirmed.reduce((a, t) => a + (t.creator.max_fee - (t.agreed_fee ?? 0)), 0);
  const ceiling = scoped.reduce((a, t) => a + t.creator.max_fee, 0);
  const slaLeft = b ? Date.parse(b.createdAt) + SLA_MS - now : SLA_MS;
  const done = !!b && b.status === "ACTIVE" && scoped.length > 0 && resolved === scoped.length;
  const replies = (s?.emails ?? []).filter((e) => e.direction === "in").length;

  // ---- toasts + confetti on state changes
  const prev = useRef<Record<string, State> | null>(null);
  const prevDone = useRef(false);
  const prevBatch = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!b) { prev.current = null; prevDone.current = false; prevBatch.current = undefined; return; }
    if (prevBatch.current !== b.id) { prevBatch.current = b.id; prev.current = null; prevDone.current = !!b.summarySent; } // switched campaign: no toasts, no confetti
    if (prev.current) for (const t of all) {
      const was = prev.current[t.invite_id];
      if (was && was !== t.state) {
        if (t.state === "CONFIRMED") push("ok", `${t.creator.name} confirmed at ${inr(t.agreed_fee)}`);
        else if (t.state === "ESCALATED") push("warn", `${t.creator.name} asked for something outside the brief. Escalated to the manager.`);
        else if (t.state === "DECLINED") push("bad", `${t.creator.name} is out: ${t.why ?? "declined"}`);
        else if (t.state === "NO_RESPONSE") push("info", `${t.creator.name} never replied. Thread locked.`);
      }
    }
    prev.current = Object.fromEntries(all.map((t) => [t.invite_id, t.state]));
    const d = b.status === "ACTIVE" && all.length > 0 && all.every((t) => t.state !== "AWAITING_REPLY");
    if (d && !prevDone.current && prev.current) { setConfetti(true); push("ok", "All creators resolved. Summary sent to the manager."); }
    prevDone.current = d;
  }, [b, all, push]);

  // ---- upload / demo flows
  const reallyUpload = (f?: File, kind?: "demo" | "broken") => run(async () => {
    const fd = new FormData(); if (f) fd.append("file", f); if (kind) fd.append("kind", kind);
    const r = await (await fetch("/api/upload", { method: "POST", body: fd })).json().catch(() => null);
    if (r?.batch_id) batchSel.current = r.batch_id; // show the campaign that was just uploaded; earlier ones keep running
    setSel(null); setCampaign("all"); setFilter("All"); setPre(null);
  });
  const pickFile = async (f: File) => {
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const r = await (await fetch("/api/upload?dry=1", { method: "POST", body: fd })).json();
      if (r.ok) setPre({ file: f, rows: r.rows }); else if (r.emailList?.length) setImp({ file: f, emails: r.emailList, errors: r.errors }); else await reallyUpload(f); // failures are recorded as an aborted batch with the error report
    } finally { setBusy(false); }
  };
  const importEmails = (v: ImportValues) => run(async () => { const r = await post("/api/upload/emails", v); if (r?.batch_id) batchSel.current = r.batch_id; setImp(null); setSel(null); setCampaign("all"); setFilter("All"); });
  const loadDemo = async () => { await reallyUpload(undefined, "demo"); push("info", "Demo data uses fake addresses. Nothing real is sent, whatever the mode."); };
  const demo = useDemo({
    select: (inv) => { setSel(inv); setTab("thread"); },
    reload: load,
    batchId: () => batchSel.current,
    prepare: async () => { await reallyUpload(undefined, "demo"); setConfetti(false); push("info", "Guided demo: fake creators, nothing real is sent."); },
  });

  useEffect(() => { // landing page "Watch the guided demo" -> /dashboard?demo=1
    if (new URLSearchParams(window.location.search).get("demo") === "1") { window.history.replaceState({}, "", "/dashboard"); demo.start(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Start over: drop the campaign from the dashboard (emails already sent stay sent; opt-outs are kept). */
  const clearAll = () => {
    if (!b?.demo && !window.confirm("Clear this campaign from the dashboard? Emails already sent stay sent.")) return;
    demo.stop();
    run(async () => { await post(b ? `/api/reset?batch=${b.id}` : "/api/reset"); batchSel.current = null; setSel(null); setCampaign("all"); setFilter("All"); });
  };

  const sendReply = (msg: string) => { if (!thread || !msg.trim()) return; setText(""); run(() => post("/api/reply", { invite_id: thread.invite_id, text: msg, batch_id: b?.id })); };
  const silence = (id?: string) => run(() => post("/api/silence", { ...(id ? { invite_id: id } : {}), batch_id: b?.id }));
  const csv = () => {
    const l = ["invite_id,name,email,campaign,state,agreed_fee,decision"].concat(all.map((t) => [t.invite_id, t.creator.name, t.creator.email, t.inv.campaign, t.state, t.agreed_fee ?? "", (t.why ?? "").replace(/"/g, "'")].map((v) => `"${v}"`).join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([l.join("\n")], { type: "text/csv" })); a.download = "glowleaf-results.csv"; a.click();
  };

  // ---- keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, typing = ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setModal((m) => (m === "palette" ? null : "palette")); return; }
      if (e.key === "Escape") { setModal(null); setPre(null); return; }
      if (typing) return;
      if (demo.active && (e.key === "ArrowRight" || (e.key === " " && el.tagName === "BODY"))) { e.preventDefault(); demo.next(); return; }
      if (e.key === "?") { setModal("help"); return; }
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !rows.length) return;
      e.preventDefault();
      const i = rows.findIndex((t) => t.invite_id === sel);
      setSel(rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))].invite_id);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const commands = [
    { label: "Run the guided demo", hint: "voice optional", icon: Play, run: () => demo.start() },
    { label: "Upload .xlsx", icon: Upload, run: () => file.current?.click() },
    { label: "Download template", icon: Download, run: () => (window.location.href = "/Glowleaf_Input_Template.xlsx") },
    { label: "Load the 8-creator demo data", icon: Users, run: () => loadDemo() },
    { label: "Test a broken Excel (fail-fast demo)", icon: FileWarning, run: () => reallyUpload(undefined, "broken") },
    { label: "Open Email Studio", hint: "all 9 emails", icon: Mail, run: () => setModal("studio") },
    { label: "Simulate silence for everyone waiting", icon: Timer, run: () => silence() },
    { label: "Open manager outbox", icon: Bell, run: () => setModal("outbox") },
    { label: "Export results as CSV", icon: FileDown, run: csv },
    ...(b ? [{ label: (s?.batches?.length ?? 0) > 1 ? "Clear this campaign" : "Clear the dashboard (start over)", icon: RotateCcw, run: clearAll }] : []),
    ...((s?.batches?.length ?? 0) > 1 ? [{ label: "Clear all campaigns", icon: RotateCcw, run: () => { if (window.confirm("Clear ALL campaigns from the dashboard? Emails already sent stay sent.")) { demo.stop(); run(async () => { await post("/api/reset"); batchSel.current = null; setSel(null); setCampaign("all"); setFilter("All"); }); } } }] : []),
    { label: "Settings & Google account", icon: Settings, run: () => setModal("drawer") },
    { label: "Switch theme (light / dark / system)", hint: theme.mode, icon: Sun, run: theme.next },
    { label: "Keyboard shortcuts", hint: "?", icon: Keyboard, run: () => setModal("help") },
  ];

  const stages = [
    { label: "Upload", ok: !!b, sub: b ? (b.status === "ABORTED" ? "Failed validation" : `${all.length} invitations`) : "Excel workbook" },
    { label: "Outreach", ok: b?.status === "ACTIVE", sub: b?.status === "ACTIVE" ? `${s?.emails.filter((e) => e.direction === "out" && !e.subject.startsWith("ESC") && e.subject !== "Creator outreach summary").length ?? 0} emails sent` : "Personalised emails" },
    { label: "Negotiate", ok: done, sub: b?.status === "ACTIVE" ? `${resolved}/${scoped.length} resolved` : "Rules, not guesses" },
    { label: "Summary", ok: !!b?.summarySent, sub: b?.summarySent ? "Sent to manager" : "Automatic" },
  ];

  return (
    <div className="min-h-screen pb-24">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-brandbg focus:px-4 focus:py-2 focus:text-sm focus:text-white">Skip to content</a>
      <input ref={file} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); e.target.value = ""; }} />
      <Toasts toasts={toasts} />
      {confetti && <Confetti onDone={() => setConfetti(false)} />}

      <nav className="top-0 z-30 md:sticky border-b border-ink/[0.06] bg-surface/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-4 py-2.5 md:px-6">
          <Link href="/" className="mr-1 flex items-center gap-2" aria-label="Glowleaf Outreach home">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] text-white shadow-sm"><Leaf className="h-4 w-4" /></span>
            <span className="text-[15px] font-semibold tracking-tight">Glowleaf <span className="font-normal text-ink/60">Outreach</span></span>
          </Link>
          {(s?.batches?.length ?? 0) > 1 && (
            <select aria-label="Campaign upload" value={b?.id ?? ""} onChange={(e) => { pickBatch(e.target.value); setSel(null); setCampaign("all"); setFilter("All"); load(); }} className="pill max-w-[230px] cursor-pointer appearance-none truncate pr-4 font-medium">
              {s!.batches!.map((x, i) => <option key={x.id} value={x.id}>{`#${i + 1} · ${new Date(x.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${x.campaigns[0] ?? "Upload"}${x.demo ? " (demo)" : ""} · ${x.status === "ABORTED" ? "rejected" : `${x.resolved}/${x.total}`}`}</option>)}
            </select>
          )}
          {campaigns.length > 1 && (
            <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className="pill cursor-pointer appearance-none pr-4 font-medium">
              <option value="all">All campaigns</option>{campaigns.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          <span className="mx-auto" />
          {s?.google.connected && s.google.expired ? (
            <a className="btn border-rose-300 text-rose-700 dark:text-rose-300" href="/api/auth/google" title="Google rejected the saved login, so no email can be sent or read until you reconnect">Gmail login expired · Reconnect</a>
          ) : s?.google.connected ? (
            <>
              <span className="pill border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 font-medium text-emerald-800 dark:text-emerald-300 shadow-[0_0_14px_rgba(52,199,89,.3)]">
                <span className="relative flex h-2 w-2"><span className={`${live ? "animate-ping" : ""} absolute h-2 w-2 rounded-full bg-emerald-500 opacity-70`} /><span className="h-2 w-2 rounded-full bg-emerald-500" /></span>
                Gmail {live ? "Live" : "Connected · Simulator"} · {s.google.email}
              </span>
              <span className="pill hidden border-brand/20 text-brand lg:inline-flex"><ShieldCheck className="h-3.5 w-3.5" /> Excel-only allowlist</span>
            </>
          ) : <a className="btn" href="/api/auth/google">Connect Gmail</a>}
          {b?.status === "ACTIVE" && <span className={`pill ${slaLeft < 0 && !done ? "border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300" : ""}`} title="2-hour resolution SLA"><Timer className="h-3.5 w-3.5" />{done ? "SLA met" : slaLeft < 0 ? "SLA breached" : `SLA ${hms(slaLeft)}`}</span>}
          <span className="pill" title="LLM tokens used for this campaign"><Cpu className="h-3.5 w-3.5" /> <b><CountUp value={b?.tokens ?? 0} /></b> tokens</span>
          <button className="btn-primary" onClick={() => demo.start()} disabled={demo.active}><Play className="h-3.5 w-3.5" /> Guided demo</button>
          <button className="btn" onClick={() => setModal("studio")}><Mail className="h-4 w-4" /><span className="hidden xl:inline">Emails</span></button>
          <button className="btn" onClick={() => setModal("outbox")} aria-label="Manager outbox"><Bell className="h-4 w-4" />{mgrMail.length > 0 && <span className="rounded-full bg-brandbg px-1.5 text-[11px] text-white">{mgrMail.length}</span>}</button>
          <ThemeToggle mode={theme.mode} next={theme.next} />
          <button className="btn" onClick={() => setModal("palette")} aria-label="Command palette"><Command className="h-4 w-4" />K</button>
          <button className="btn" onClick={() => setModal("drawer")} aria-label="Settings"><Settings className="h-4 w-4" /></button>
        </div>
      </nav>

      <main id="main" className="mx-auto max-w-[1400px] px-4 pt-5 md:px-6">
        {banner && <p className="card mb-3 flex items-center px-4 py-2.5 text-sm">{banner}<button className="ml-auto text-ink/60" aria-label="Dismiss message" onClick={() => setBanner("")}>✕</button></p>}
        {(live || timerOn) && (
          <p className="mb-3 flex flex-wrap items-center gap-3 text-xs text-ink/75">
            <span className={`h-2 w-2 rounded-full ${syncErr ? "bg-rose-500" : "animate-pulse bg-emerald-500"}`} />
            {live ? <>Autonomous scanner active · checking every 5s{lastSync ? ` · last ${Math.max(0, Math.round((now - lastSync) / 1000))}s ago` : ""}{s?.lastScanAt ? ` · server scan ${ago(s.lastScanAt, now)}` : ""}</> : <>Silence timer active ({s?.silence === "2min" ? "2 min" : "45 min"})</>}
            {syncErr && <span className="text-rose-600 dark:text-rose-400">{syncErr}</span>}
            <button className="btn !py-1 !text-xs" disabled={syncing} onClick={sync}><RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} /> Scan now</button>
          </p>
        )}

        {!loaded && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}</div>}
        {b?.demo && (
          <div className="card fade-up mb-4 flex flex-wrap items-center gap-3 border-amber-300/60 px-4 py-3 text-sm dark:border-amber-500/30">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"><Sparkles className="h-4 w-4" /></span>
            <p className="min-w-0 flex-1"><b>You&apos;re looking at demo data</b> (fake creators, nothing real was sent). Upload your own Excel and it replaces this.</p>
            <button className="btn-primary !py-1.5 !text-xs" onClick={() => file.current?.click()}><Upload className="h-3.5 w-3.5" /> Upload .xlsx</button>
            <button className="btn !py-1.5 !text-xs" onClick={clearAll}><RotateCcw className="h-3.5 w-3.5" /> Clear demo data</button>
          </div>
        )}
        {b?.status === "ABORTED" && <ErrorPanel errors={b.errors} />}

        {loaded && !b && <Hero demo={() => demo.start()} upload={() => file.current?.click()} broken={() => reallyUpload(undefined, "broken")} studio={() => setModal("studio")} />}

        {b?.status === "ACTIVE" && (
          <>
            <ol className="fade-up mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
              {stages.map((st, i) => (
                <li key={st.label} className="card flex items-center gap-3 px-4 py-3">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors duration-500 ${st.ok ? "bg-brandbg text-white" : i === stages.findIndex((x) => !x.ok) ? "bg-[#52B788]/25 text-brand ring-2 ring-[#52B788]/50" : "bg-ink/[0.06] text-ink/60"}`}>{st.ok ? "✓" : i + 1}</span>
                  <div className="min-w-0"><p className="text-sm font-medium leading-tight">{st.label}</p><p className="truncate text-xs text-ink/60">{st.sub}</p></div>
                </li>
              ))}
            </ol>

            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icon={<Gauge className="h-4 w-4" />} tone="from-emerald-100 to-emerald-50 dark:from-emerald-500/25 dark:to-emerald-500/5" title="Resolution velocity">
                <div className="flex items-center gap-4"><div className="relative"><Ring pct={scoped.length ? resolved / scoped.length : 0} /><span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">{scoped.length ? Math.round((resolved / scoped.length) * 100) : 0}%</span></div>
                  <div><p className="text-2xl font-semibold tabular-nums"><CountUp value={resolved} /><span className="text-base text-ink/60"> / {scoped.length}</span></p><p className="text-xs text-ink/65 tabular-nums">{done ? "All resolved" : slaLeft < 0 ? "SLA breached" : `${hms(slaLeft)} on the SLA clock`}</p></div></div>
              </Kpi>
              <Kpi icon={<Wallet className="h-4 w-4" />} tone="from-amber-100 to-amber-50 dark:from-amber-500/25 dark:to-amber-500/5" title="Confirmed deals">
                <p className="text-2xl font-semibold tabular-nums"><CountUp value={confirmed.length} /><span className="ml-2 text-base font-normal text-ink/70"><CountUp value={spend} money /></span></p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 tabular-nums"><CountUp value={saved} money /> saved below the max fee</p>
              </Kpi>
              <button className="text-left" onClick={() => { setFilter("Escalated"); const t = scoped.find((x) => x.state === "ESCALATED"); if (t) setSel(t.invite_id); else setModal("outbox"); }}>
                <Kpi icon={<AlertTriangle className="h-4 w-4" />} tone="from-violet-100 to-violet-50 dark:from-violet-500/25 dark:to-violet-500/5" title="Manager escalations" hover>
                  <p className="text-2xl font-semibold tabular-nums text-violet-700 dark:text-violet-300"><CountUp value={n("ESCALATED")} /></p>
                  <p className="truncate text-xs text-ink/65">{scoped.filter((t) => t.state === "ESCALATED").map((t) => `ESCALATION [${t.invite_id}]`).join(" · ") || "Nothing needs you"}</p>
                </Kpi>
              </button>
              <Kpi icon={<Lock className="h-4 w-4" />} tone="from-stone-200 to-stone-50 dark:from-stone-500/25 dark:to-stone-500/5" title="Closed & guardrails">
                <p className="text-2xl font-semibold tabular-nums"><CountUp value={n("DECLINED")} /><span className="text-sm font-normal text-ink/65"> declined</span> · <CountUp value={n("NO_RESPONSE")} /><span className="text-sm font-normal text-ink/65"> silent</span></p>
                <p className="flex items-center gap-1 text-xs text-brand tabular-nums"><ShieldCheck className="h-3.5 w-3.5" />{s?.ignoredCount ?? 0} non-Excel emails ignored</p>
              </Kpi>
            </section>

            <section className="card mt-3 grid gap-4 p-4 md:grid-cols-[1.4fr_1fr_1fr]">
              <div>
                <p className="mb-2 text-xs font-medium text-ink/65">Outcome mix</p>
                <div className="flex h-3 overflow-hidden rounded-full bg-ink/[0.06]">
                  {(["CONFIRMED", "AWAITING_REPLY", "ESCALATED", "DECLINED", "NO_RESPONSE"] as State[]).map((st) => n(st) > 0 && <span key={st} className={`${DOT[st]} transition-all duration-700`} style={{ width: `${(n(st) / scoped.length) * 100}%` }} title={`${LABEL[st]} ${n(st)}`} />)}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/70">{(["CONFIRMED", "AWAITING_REPLY", "ESCALATED", "DECLINED", "NO_RESPONSE"] as State[]).map((st) => <span key={st} className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${DOT[st]}`} />{LABEL[st]} <b className="tabular-nums text-ink/80">{n(st)}</b></span>)}</div>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-ink/65">Budget committed vs ceiling</p>
                <div className="h-3 overflow-hidden rounded-full bg-ink/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-[#52B788] to-[#1B4332] transition-all duration-700" style={{ width: `${ceiling ? (spend / ceiling) * 100 : 0}%` }} /></div>
                <p className="mt-2 text-xs tabular-nums text-ink/70"><b className="text-ink/80">{inr(spend)}</b> of {inr(ceiling)} max budget</p>
              </div>
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brandbg/10 text-brand"><Bot className="h-5 w-5" /></span>
                <div><p className="text-xs font-medium text-ink/65">AI cost</p><p className="text-lg font-semibold tabular-nums">{b.tokens} tokens</p><p className="text-xs text-ink/65 tabular-nums">across {replies} repl{replies === 1 ? "y" : "ies"}</p></div></div>
            </section>

            <section className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
              <Pipeline all={scoped} rows={rows} sel={sel} setSel={(id) => { setSel(id); setTab("thread"); }} filter={filter} setFilter={setFilter} q={q} setQ={setQ} busy={busy} silence={silence} timer={s?.silence ?? "manual"} now={now} />
              <ThreadPane thread={thread} emails={emails} tab={tab} setTab={setTab} audit={s?.audit ?? []} feed={feed} live={live} busy={busy} sendReply={sendReply} silence={() => thread && silence(thread.invite_id)} now={now} text={text} setText={setText} timer={s?.silence ?? "manual"} />
            </section>
          </>
        )}
      </main>

      <DemoDirector d={demo} openOutbox={() => setModal("outbox")} />
      {modal === "palette" && <Palette commands={commands} close={() => setModal(null)} />}
      {modal === "outbox" && <Outbox mail={mgrMail} close={() => setModal(null)} />}
      {modal === "studio" && <EmailStudio close={() => setModal(null)} live={live} toast={push} />}
      {modal === "help" && <Shortcuts close={() => setModal(null)} />}
      {modal === "drawer" && s && <Drawer s={s} live={live} close={() => setModal(null)} reload={load} run={run} />}
      {imp && <EmailImport emails={imp.emails} errors={imp.errors} live={live} defaultManager={s?.google.email ?? ""} onGo={importEmails} onCancel={() => { const f = imp.file; setImp(null); reallyUpload(f); }} />}
      {pre && <Preflight rows={pre.rows} live={live} replacing={!!b} close={() => setPre(null)} preview={() => setModal("studio")} onGo={() => reallyUpload(pre.file)} />}
    </div>
  );
}

function Kpi({ icon, tone, title, children, hover }: { icon: React.ReactNode; tone: string; title: string; children: React.ReactNode; hover?: boolean }) {
  return (
    <div className={`card fade-up h-full p-4 transition ${hover ? "hover:-translate-y-0.5 hover:shadow-lg" : ""}`}>
      <div className="mb-2.5 flex items-center gap-2"><span className={`grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br text-brand ${tone}`}>{icon}</span><p className="text-xs font-medium text-ink/65">{title}</p></div>
      {children}
    </div>
  );
}

function Hero({ demo, upload, broken, studio }: { demo: () => void; upload: () => void; broken: () => void; studio: () => void }) {
  return (
    <section className="card fade-up relative mx-auto mt-8 max-w-2xl overflow-hidden px-6 py-10 text-center">
      <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-[#95D5B2]/40 blur-3xl dark:bg-[#2D6A4F]/30" />
      <div className="relative">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] text-white shadow-lg"><Leaf className="h-6 w-6" /></span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight md:text-3xl">Start a campaign</h1>
        <p className="mx-auto mt-2 max-w-md text-ink/70">Upload your creator workbook. Every row is checked first, then each creator is emailed and negotiated with.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button className="btn-primary !px-6 !py-2.5" onClick={upload}><Upload className="h-4 w-4" /> Upload .xlsx</button>
          <button className="btn !px-5 !py-2.5" onClick={demo}><Play className="h-4 w-4" /> Watch the guided demo</button>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-ink/65">
          <a className="inline-flex items-center gap-1 underline-offset-2 hover:underline" href="/Glowleaf_Input_Template.xlsx" download><Download className="h-3.5 w-3.5" />Template</a>
          <button className="inline-flex items-center gap-1 underline-offset-2 hover:underline" onClick={broken}><FileWarning className="h-3.5 w-3.5" />Test a broken Excel</button>
          <button className="inline-flex items-center gap-1 underline-offset-2 hover:underline" onClick={studio}><Mail className="h-3.5 w-3.5" />See the emails</button>
          <Link className="inline-flex items-center gap-1 underline-offset-2 hover:underline" href="/"><ArrowRight className="h-3.5 w-3.5" />About the project</Link>
        </div>
      </div>
    </section>
  );
}

function ErrorPanel({ errors }: { errors: ValidationError[] }) {
  return (
    <section className="card fade-up mb-4 border-rose-200 dark:border-rose-500/30 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-rose-700 dark:text-rose-300"><AlertTriangle className="h-5 w-5" /> Validation failed. No emails were sent ({errors.length} issue{errors.length > 1 ? "s" : ""})</h2>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs uppercase text-ink/60"><tr><th className="py-1 pr-3">Sheet</th><th className="pr-3">Row</th><th className="pr-3">Field</th><th>Problem</th></tr></thead>
        <tbody>{errors.map((e, i) => <tr key={i} className="border-t border-ink/[0.06]"><td className="py-1.5 pr-3">{e.sheet}</td><td className="pr-3 tabular-nums">{e.row ?? "—"}</td><td className="pr-3 font-mono text-xs">{e.field}</td><td>{e.message}</td></tr>)}</tbody></table></div>
      <p className="mt-3 text-xs text-ink/65">Fix the workbook and upload it again. Nothing is sent until every check passes.</p>
    </section>
  );
}
