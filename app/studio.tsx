"use client";
import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, LogOut, Search, Send, X } from "lucide-react";
import type { Email, ValidationError } from "../lib/types";
import { EmailFrame, GoogleState, Modal, ModalHead, AppState, inr, post, time } from "./ui";

interface Sample { key: string; label: string; when: string; subject: string; to: string; body: string; html?: string }

export function EmailStudio({ close, live, toast }: { close: () => void; live: boolean; toast: (tone: "ok" | "bad" | "info", t: string) => void }) {
  const [list, setList] = useState<Sample[]>([]);
  const [key, setKey] = useState("outreach");
  const [plain, setPlain] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => { fetch("/api/preview").then((r) => r.json()).then(setList); }, []);
  const cur = list.find((s) => s.key === key);
  const test = async () => {
    setSending(true);
    const r = await post("/api/test-email", { key });
    setSending(false);
    toast(r.ok ? "ok" : "bad", r.ok ? `Test email sent to ${r.to}. Check your inbox.` : r.error || "Could not send");
  };
  return (
    <Modal close={close} wide>
      <ModalHead title="Email Studio" close={close}><span className="text-xs text-ink/60">Every email the agent can send, exactly as creators see it</span></ModalHead>
      <div className="grid gap-4 p-4 md:grid-cols-[230px_1fr]">
        <ul className="flex gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
          {list.map((s) => (
            <li key={s.key}><button onClick={() => setKey(s.key)} className={`w-full whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition md:whitespace-normal ${key === s.key ? "bg-brandbg text-white" : "hover:bg-ink/[0.04]"}`}>{s.label}</button></li>
          ))}
        </ul>
        {cur ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div><p className="text-sm font-semibold">{cur.subject}</p><p className="text-xs text-ink/65">{cur.when}</p></div>
              <div className="ml-auto flex items-center gap-2">
                {cur.html && <div className="seg"><button data-on={!plain} aria-pressed={!plain} onClick={() => setPlain(false)}>Designed</button><button data-on={plain} aria-pressed={plain} onClick={() => setPlain(true)}>Plain text</button></div>}
                {live && cur.key !== "summary" && <button className="btn-primary !py-1 !text-xs" disabled={sending} onClick={test}><Send className="h-3.5 w-3.5" />{sending ? "Sending…" : "Send test to me"}</button>}
              </div>
            </div>
            {plain || !cur.html ? <pre className="whitespace-pre-wrap rounded-xl bg-ink/[0.03] p-4 font-sans text-sm leading-relaxed">{cur.body}</pre> : <EmailFrame html={cur.html} h={600} />}
            {!live && <p className="mt-3 text-xs text-ink/60">Connect Gmail and switch to Live mode to send any of these to yourself as a test.</p>}
          </div>
        ) : <div className="skeleton h-96 rounded-xl" />}
      </div>
    </Modal>
  );
}

interface Row { invite_id: string; name: string; email: string; niche: string; standard_fee: number; max_fee: number; campaign: string; deliverables: string }
export function Preflight({ rows, live, onGo, close, preview, replacing }: { rows: Row[]; live: boolean; onGo: () => void; close: () => void; preview: () => void; replacing?: boolean }) {
  const camps = new Set(rows.map((r) => r.campaign)).size;
  const checks = [`Both sheets found: Creators and Invitations`, `${rows.length} invitations linked to ${new Set(rows.map((r) => r.email)).size} creators`, "Every creator email and manager email is valid", "All fees are numeric and standard ≤ max", `${camps} campaign${camps > 1 ? "s" : ""} detected`];
  return (
    <Modal close={close} wide>
      <ModalHead title="Pre-flight check" close={close} />
      <div className="grid gap-5 p-5 md:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="mb-3 text-sm text-ink/75">Workbook passed validation. Nothing has been sent yet.{replacing && " Starting this replaces the campaign currently on the dashboard."}</p>
          <ul className="space-y-2">{checks.map((c) => <li key={c} className="flex items-start gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />{c}</li>)}</ul>
          <button className="btn mt-4 !text-xs" onClick={preview}>Preview the outreach email</button>
          {live && <p className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-500/15 p-3 text-xs text-amber-900 dark:text-amber-300"><b>Live Gmail mode.</b> {rows.length} real emails will be sent from your connected account.</p>}
        </div>
        <div className="max-h-72 overflow-y-auto rounded-xl border border-ink/[0.06]">
          <table className="w-full text-xs"><thead className="sticky top-0 bg-ink/[0.03] text-left text-ink/60"><tr><th className="px-3 py-2">Creator</th><th>Email</th><th className="text-right">Offer</th><th className="px-3 text-right">Max</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.invite_id} className="border-t border-ink/[0.04]"><td className="px-3 py-2 font-medium">{r.name}<div className="font-normal text-ink/60">{r.invite_id}</div></td><td className="text-ink/75">{r.email}</td><td className="text-right tabular-nums">{inr(r.standard_fee)}</td><td className="px-3 text-right tabular-nums">{inr(r.max_fee)}</td></tr>)}</tbody></table>
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-ink/[0.06] px-5 py-3"><button className="btn" onClick={close}>Cancel</button><button className="btn-primary" onClick={onGo}><Send className="h-4 w-4" />{live ? `Send ${rows.length} real emails` : `Start outreach (${rows.length})`}</button></div>
    </Modal>
  );
}

export function Outbox({ mail, close }: { mail: Email[]; close: () => void }) {
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<Email | null>(null);
  return (
    <Modal close={close}>
      <ModalHead title="Manager Outbox" close={close} />
      <div className="space-y-3 p-5">
        {mail.length === 0 && <p className="py-8 text-center text-sm text-ink/60">No escalations yet. The summary is sent automatically once every invitation is resolved.</p>}
        {mail.map((e) => (
          <div key={e.id} className="rounded-xl bg-ink/[0.03] p-3 text-sm">
            <p className="flex justify-between gap-2 font-semibold"><span>{e.subject}</span><span className="text-xs font-normal text-ink/60">to {e.to} · {time(e.at)}</span></p>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-xs text-ink/80">{e.body}</pre>
            <div className="mt-2 flex gap-2">
              {e.subject === "Creator outreach summary" && <button className="btn !py-1 !text-xs" onClick={() => { navigator.clipboard?.writeText(e.body); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy summary"}</button>}
              {e.html && <button className="btn !py-1 !text-xs" onClick={() => setView(e)}>View designed email</button>}
            </div>
          </div>
        ))}
      </div>
      {view && <Modal close={() => setView(null)} wide><ModalHead title={view.subject} close={() => setView(null)} /><div className="p-5"><EmailFrame html={view.html!} h={640} /></div></Modal>}
    </Modal>
  );
}

export function Palette({ commands, close }: { commands: { label: string; hint?: string; icon: React.ElementType; run: () => void }[]; close: () => void }) {
  const [q, setQ] = useState(""), [i, setI] = useState(0);
  const list = commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  const go = (c?: (typeof list)[number]) => { if (c) { close(); c.run(); } };
  return (
    <Modal close={close}>
      <div className="flex items-center gap-2 border-b border-ink/[0.06] px-4 py-3"><Search className="h-4 w-4 text-ink/60" />
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Type a command…" className="flex-1 bg-transparent text-sm outline-none"
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); } if (e.key === "Enter") go(list[i]); }} /></div>
      <ul className="max-h-[60vh] overflow-y-auto p-2">{list.map((c, k) => <li key={c.label}><button onMouseEnter={() => setI(k)} onClick={() => go(c)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${k === i ? "bg-brandbg/[0.07]" : ""}`}><c.icon className="h-4 w-4 text-brand" />{c.label}{c.hint && <span className="ml-auto text-xs text-ink/60">{c.hint}</span>}</button></li>)}</ul>
    </Modal>
  );
}

export function Shortcuts({ close }: { close: () => void }) {
  const rows = [["⌘ K", "Command palette"], ["↑ / ↓", "Move between creators"], ["Esc", "Close any panel"], ["→ / Space", "Next demo step (pauses auto-play)"], ["?", "This help"]];
  return <Modal close={close}><ModalHead title="Keyboard shortcuts" close={close} /><ul className="space-y-2 p-5 text-sm">{rows.map(([k, d]) => <li key={k} className="flex items-center justify-between"><span>{d}</span><kbd className="rounded-md border border-ink/10 bg-ink/[0.04] px-2 py-0.5 font-mono text-xs">{k}</kbd></li>)}</ul></Modal>;
}

export function Drawer({ s, live, close, reload, run }: { s: AppState; live: boolean; close: () => void; reload: () => Promise<void>; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const g: GoogleState = s.google;
  const [f, setF] = useState({ host: "", port: 587, secure: false, user: "", pass: "", from: "", ...s.settings, google_client_id: g.client_id, google_client_secret: g.has_secret ? "••••••" : "" });
  const set = (k: string, v: string | number | boolean) => setF({ ...f, [k]: v });
  const inp = "w-full rounded-xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-brand";
  return (
    <Modal side close={close}>
      <div className="mb-4 flex items-center"><h2 className="text-lg font-semibold">Settings</h2><button className="ml-auto rounded-full p-1 hover:bg-ink/5" onClick={close}><X className="h-4 w-4" /></button></div>
      <h3 className="mb-2 text-sm font-semibold">Google account</h3>
      {g.connected ? (
        <div className="mb-3 space-y-2 text-sm">
          <p className="flex items-center gap-2">Connected as <b className="truncate">{g.email}</b><button className="btn ml-auto !py-1 !text-xs" onClick={() => run(() => post("/api/auth/google/disconnect"))}><LogOut className="h-3.5 w-3.5" /> Disconnect</button></p>
          <p className="flex items-center gap-2">Delivery mode<span className="seg ml-auto">{(["live", "sim"] as const).map((m) => <button key={m} data-on={(live ? "live" : "sim") === m} aria-pressed={(live ? "live" : "sim") === m} onClick={() => run(() => post("/api/mode", { mode: m }))}>{m === "live" ? "Live Gmail" : "Simulator"}</button>)}</span></p>
        </div>
      ) : <a className="btn-primary mb-3" href="/api/auth/google">Connect Gmail</a>}
      <div className="space-y-2">
        <input className={inp} aria-label="Google Client ID" placeholder="Google Client ID" value={f.google_client_id} onChange={(e) => set("google_client_id", e.target.value)} />
        <input className={inp} aria-label="Google Client Secret" placeholder="Google Client Secret" type="password" value={f.google_client_secret} onChange={(e) => set("google_client_secret", e.target.value)} />
        <p className="text-xs text-ink/65">Authorized redirect URI to add in Google Cloud: <code className="break-all text-ink/80">{g.redirect_uri}</code></p>
      </div>
      <h3 className="mb-2 mt-5 text-sm font-semibold">Silence timer</h3>
      <select value={s.silence} onChange={(e) => run(() => post("/api/mode", { silence: e.target.value }))} className={inp}>
        <option value="manual">Manual only</option><option value="2min">2-minute live demo timer</option><option value="45min">45-minute production SLA timer</option>
      </select>
      <h3 className="mb-1 mt-5 text-sm font-semibold">SMTP (optional, Simulator mode only)</h3>
      <div className="space-y-2">
        <input className={inp} aria-label="SMTP host" placeholder="SMTP host" value={String(f.host)} onChange={(e) => set("host", e.target.value)} />
        <div className="flex gap-2"><input className={inp} aria-label="Port" placeholder="Port" type="number" value={Number(f.port)} onChange={(e) => set("port", e.target.value)} /><label className="flex items-center gap-1 whitespace-nowrap text-sm"><input type="checkbox" checked={!!f.secure} onChange={(e) => set("secure", e.target.checked)} /> SSL</label></div>
        <input className={inp} aria-label="Username" placeholder="Username" value={String(f.user)} onChange={(e) => set("user", e.target.value)} />
        <input className={inp} aria-label="Password" placeholder="Password" type="password" value={String(f.pass)} onChange={(e) => set("pass", e.target.value)} />
        <input className={inp} aria-label="From address" placeholder="From address" value={String(f.from)} onChange={(e) => set("from", e.target.value)} />
      </div>
      <button className="btn-primary mt-5 w-full justify-center" onClick={async () => { await post("/api/settings", f); await reload(); close(); }}>Save</button>
      <p className="mt-3 text-xs text-ink/60">Credentials are stored server-side, never in the browser.</p>
      {s.gate && <p className="mt-4 flex items-center gap-2 border-t border-ink/10 pt-4 text-sm">Signed in as <b className="truncate">{s.user}</b><a className="btn ml-auto !py-1 !text-xs" href="/api/auth/logout">Sign out</a></p>}
    </Modal>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export interface ImportValues { emails: string[]; campaign: string; deliverables: string; post_deadline: string; standard_fee: number; max_fee: number; manager_email: string }

/** The file had no Creators/Invitations sheets but did contain email addresses: explain the rejection, offer to build a campaign from them. */
export function EmailImport({ emails, errors, live, defaultManager, onGo, onCancel }: { emails: string[]; errors: ValidationError[]; live: boolean; defaultManager: string; onGo: (v: ImportValues) => void; onCancel: () => void }) {
  const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({ campaign: "Test Campaign", deliverables: "1 Reel", post_deadline: inDays(14), standard_fee: "10000", max_fee: "14000", manager_email: defaultManager });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const std = Number(f.standard_fee), max = Number(f.max_fee);
  const problem = !f.campaign.trim() ? "Enter a campaign name." : !f.deliverables.trim() ? "Enter the deliverables." : !(std > 0 && max > 0) ? "Fees must be positive numbers." : std > max ? "The standard fee can't be above the max fee." : !EMAIL_RE.test(f.manager_email.trim()) ? "Enter the manager's email (where escalations and the summary go)." : emails.length > 40 ? "Max 40 addresses at once. Remove some from the file." : "";
  const inp = "w-full rounded-xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-brand";
  return (
    <Modal close={onCancel} wide>
      <ModalHead title="This file isn't the campaign template" close={onCancel} />
      <div className="grid gap-5 p-5 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-rose-700 dark:text-rose-300">Rejected as it is. Nothing has been sent.</p>
          <ul className="mt-2 space-y-1 text-sm text-ink/75">{errors.slice(0, 4).map((e, i) => <li key={i}>• {e.message}</li>)}</ul>
          <p className="mt-3 text-sm text-ink/75">The campaign needs a <b>Creators</b> sheet (with each creator&apos;s fees) and an <b>Invitations</b> sheet. <a className="underline" href="/Glowleaf_Input_Template.xlsx" download>Download the template</a>.</p>
          <p className="mt-4 text-sm"><b>But this file has {emails.length} email address{emails.length === 1 ? "" : "es"}.</b> Fill in the missing details and we&apos;ll build the campaign from them:</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{emails.slice(0, 8).map((e) => <span key={e} className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-xs">{e}</span>)}{emails.length > 8 && <span className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-xs">+{emails.length - 8} more</span>}</div>
          {live && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/15 dark:text-amber-300"><b>Live Gmail mode is on.</b> Real emails will be sent to all {emails.length} addresses. Switch to Simulator in Settings to test safely.</p>}
        </div>
        <div className="space-y-2.5">
          <label className="block text-xs text-ink/70">Campaign<input className={inp} value={f.campaign} onChange={(e) => set("campaign", e.target.value)} /></label>
          <label className="block text-xs text-ink/70">Deliverables<input className={inp} value={f.deliverables} onChange={(e) => set("deliverables", e.target.value)} /></label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-xs text-ink/70">Post deadline<input type="date" className={inp} value={f.post_deadline} onChange={(e) => set("post_deadline", e.target.value)} /></label>
            <label className="block text-xs text-ink/70">Standard fee ₹<input inputMode="numeric" className={inp} value={f.standard_fee} onChange={(e) => set("standard_fee", e.target.value)} /></label>
            <label className="block text-xs text-ink/70">Max fee ₹<input inputMode="numeric" className={inp} value={f.max_fee} onChange={(e) => set("max_fee", e.target.value)} /></label>
          </div>
          <label className="block text-xs text-ink/70">Manager email<input type="email" className={inp} value={f.manager_email} onChange={(e) => set("manager_email", e.target.value)} placeholder="where escalations and the summary go" /></label>
          <p className="text-xs text-ink/60">Names come from the addresses (riya.kapoor@… becomes Riya Kapoor). Every creator gets the same fees and deliverables.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink/[0.08] px-5 py-3">
        {problem && <p className="mr-auto text-xs text-rose-700 dark:text-rose-300">{problem}</p>}
        <button className="btn" onClick={onCancel}>Keep it rejected</button>
        <button className="btn-primary" disabled={!!problem} onClick={() => onGo({ emails, campaign: f.campaign.trim(), deliverables: f.deliverables.trim(), post_deadline: f.post_deadline, standard_fee: std, max_fee: max, manager_email: f.manager_email.trim() })}><Send className="h-4 w-4" />{live ? `Send ${emails.length} real emails` : `Start outreach (${emails.length})`}</button>
      </div>
    </Modal>
  );
}
