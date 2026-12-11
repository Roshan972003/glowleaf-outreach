"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Monitor, Moon, Sun, X } from "lucide-react";
import type { AuditEntry, Batch, Email, State, Thread } from "../lib/types";

export interface GoogleState { connected: boolean; email: string; client_id: string; has_secret: boolean; redirect_uri: string; expired?: boolean }
export interface BatchInfo { id: string; createdAt: string; status: "ACTIVE" | "ABORTED"; demo: boolean; total: number; resolved: number; complete: boolean; confirmed: number; campaigns: string[] }
export interface AppState {
  batch: Batch | null; batches?: BatchInfo[]; emails: Email[]; settings: Record<string, string | number | boolean>; llm: boolean;
  mode: "live" | "sim"; silence: "manual" | "2min" | "45min"; google: GoogleState; gate?: boolean; user?: string | null; lastScanAt?: string | null; audit: AuditEntry[]; ignoredCount: number;
}

export const inr = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`);
export const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
export const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const ago = (iso: string, now: number) => { const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000)); return s < 5 ? "just now" : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`; };
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const LABEL: Record<State, string> = { AWAITING_REPLY: "Negotiating", CONFIRMED: "Confirmed", DECLINED: "Declined", NO_RESPONSE: "No response", ESCALATED: "Escalated" };
export const TONE: Record<State, string> = { AWAITING_REPLY: "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-200 dark:ring-amber-500/30", CONFIRMED: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-500/30", DECLINED: "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-rose-200 dark:ring-rose-500/30", NO_RESPONSE: "bg-stone-100 dark:bg-stone-500/20 text-stone-600 dark:text-stone-400 ring-stone-200 dark:ring-stone-500/30", ESCALATED: "bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 ring-violet-200 dark:ring-violet-500/30" };
export const DOT: Record<State, string> = { AWAITING_REPLY: "bg-amber-400", CONFIRMED: "bg-emerald-500", DECLINED: "bg-rose-500", NO_RESPONSE: "bg-stone-400", ESCALATED: "bg-violet-500" };

export async function post(url: string, body?: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  return r.json();
}

export const Badge = ({ state }: { state: State }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[state]}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${DOT[state]} ${state === "AWAITING_REPLY" ? "animate-pulse" : ""}`} />{LABEL[state]}
  </span>
);

export const Mono = ({ name, size = 36 }: { name: string; size?: number }) => {
  const hue = [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
  return <span className="grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.34, background: `linear-gradient(135deg, hsl(${hue} 42% 44%), hsl(${(hue + 40) % 360} 38% 32%))` }}>{name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>;
};

export function Ring({ pct, size = 64, stroke = 7 }: { pct: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: "rgb(var(--ink) / .08)" }} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#g)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }} />
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#52B788" /><stop offset="1" stopColor="#1B4332" /></linearGradient></defs>
    </svg>
  );
}

/** Animated number (₹ or plain). */
export function CountUp({ value, money }: { value: number; money?: boolean }) {
  const [v, setV] = useState(value), from = useRef(value);
  useEffect(() => {
    const a = from.current, t0 = performance.now(); let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); setV(Math.round(a + (value - a) * e)); if (k < 1) raf = requestAnimationFrame(tick); else from.current = value; };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{money ? inr(v) : v.toLocaleString("en-IN")}</>;
}

/** Where the offer sits between the standard fee and the hard max-fee ceiling. */
export function FeeMeter({ t, wide }: { t: Thread; wide?: boolean }) {
  const { standard_fee: lo, max_fee: hi } = t.creator;
  const pos = (v: number) => (hi === lo ? 50 : Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100)));
  return (
    <div className={wide ? "w-full" : "w-28"}>
      <div className="relative h-1.5 rounded-full bg-gradient-to-r from-emerald-100 via-emerald-200 to-amber-200 dark:from-emerald-900/60 dark:via-emerald-700/50 dark:to-amber-700/50">
        <span className="absolute -top-0.5 h-2.5 w-0.5 rounded bg-ink/25" style={{ left: "0%" }} />
        <span className="absolute -top-0.5 h-2.5 w-0.5 rounded bg-ink/40" style={{ left: "calc(100% - 2px)" }} title="Max fee (hard ceiling)" />
        {t.agreed_fee == null
          ? <span className="absolute -top-[3px] h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-brandbg shadow transition-all duration-700" style={{ left: `${pos(t.current_offer)}%` }} title={`Offer ${inr(t.current_offer)}`} />
          : <span className="absolute -top-1 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-white bg-emerald-500 shadow ring-2 ring-emerald-200 dark:ring-emerald-500/30 transition-all duration-700" style={{ left: `${pos(t.agreed_fee)}%` }} title={`Agreed ${inr(t.agreed_fee)}`} />}
      </div>
      {wide && <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-ink/60"><span>Standard {inr(lo)}</span><span>Max {inr(hi)}</span></div>}
    </div>
  );
}

export function Modal({ children, close, side, wide }: { children: React.ReactNode; close: () => void; side?: boolean; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { // move focus into the dialog, give it back on close
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => { if (!box.current?.contains(document.activeElement)) (box.current?.querySelector<HTMLElement>("input,button,select,textarea,[tabindex]") ?? box.current)?.focus(); }, 30);
    return () => { clearTimeout(t); prev?.focus?.(); };
  }, []);
  return (
    <div className={`fixed inset-0 z-40 flex bg-black/25 backdrop-blur-sm ${side ? "justify-end" : "items-start justify-center p-4 pt-[8vh]"}`} onClick={close}>
      <div ref={box} role="dialog" aria-modal="true" tabIndex={-1} className={`overflow-y-auto bg-surface shadow-2xl ${side ? "slide-in h-full w-full max-w-md p-5" : `pop max-h-[84vh] w-full rounded-2xl ${wide ? "max-w-5xl" : "max-w-lg"}`}`} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
export const ModalHead = ({ title, close, children }: { title: string; close: () => void; children?: React.ReactNode }) => (
  <div className="flex items-center gap-3 border-b border-ink/[0.06] px-5 py-3"><h2 className="font-semibold">{title}</h2>{children}<button className="ml-auto rounded-full p-1 hover:bg-ink/5" onClick={close} aria-label="Close dialog"><X className="h-4 w-4" /></button></div>
);

export type ThemeMode = "light" | "dark" | "system";
/** light / dark / follow-the-system, remembered in localStorage and applied as a class on <html>. */
export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>("system");
  useEffect(() => { try { setMode((localStorage.getItem("gl-theme") as ThemeMode) || "system"); } catch { /* private mode */ } }, []);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", mode === "dark" || (mode === "system" && mq.matches));
    apply();
    try { localStorage.setItem("gl-theme", mode); } catch { /* private mode */ }
    if (mode !== "system") return;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [mode]);
  const next = () => setMode((m) => (m === "light" ? "dark" : m === "dark" ? "system" : "light"));
  return { mode, setMode, next };
}
const THEME_ICON = { light: Sun, dark: Moon, system: Monitor };
export function ThemeToggle({ mode, next }: { mode: ThemeMode; next: () => void }) {
  const Icon = THEME_ICON[mode];
  return <button className="btn" onClick={next} aria-label={`Theme: ${mode}. Click to change.`} title={`Theme: ${mode}`}><Icon className="h-4 w-4" /></button>;
}

export type Toast = { id: number; tone: "ok" | "warn" | "bad" | "info"; text: string };
export function useToasts() {
  const [toasts, set] = useState<Toast[]>([]);
  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = Date.now() + Math.random();
    set((l) => [...l.slice(-3), { id, tone, text }]);
    setTimeout(() => set((l) => l.filter((x) => x.id !== id)), 5200);
  }, []);
  return { toasts, push };
}
const TT = { ok: "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300", warn: "border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-500/15 text-violet-900 dark:text-violet-300", bad: "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-300", info: "border-ink/10 bg-surface text-ink" };
export const Toasts = ({ toasts }: { toasts: Toast[] }) => (
  <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 top-16 z-50 flex w-[min(92vw,360px)] flex-col gap-2">
    {toasts.map((t) => <div key={t.id} className={`slide-in rounded-xl border px-4 py-2.5 text-sm shadow-lg ${TT[t.tone]}`}>{t.text}</div>)}
  </div>
);

export function Confetti({ onDone }: { onDone: () => void }) {
  useEffect(() => { const id = setTimeout(onDone, 4200); return () => clearTimeout(id); }, [onDone]);
  const colors = ["#1B4332", "#52B788", "#B7E4C7", "#F4A261", "#E9C46A", "#8E7DBE"];
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {Array.from({ length: 48 }, (_, i) => (
        <span key={i} className="absolute top-0 block h-2.5 w-1.5 rounded-sm" style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animation: `fall ${2.4 + (i % 5) * 0.35}s ${(i % 9) * 0.12}s ease-in forwards`, transform: `rotate(${i * 20}deg)` }} />
      ))}
    </div>
  );
}

/** Rendered email in an isolated iframe. */
export const EmailFrame = ({ html, h = 520 }: { html: string; h?: number }) => (
  <iframe title="Email preview" sandbox="" srcDoc={html} className="w-full rounded-xl border border-ink/[0.06] bg-[#F5F5F7]" style={{ height: h }} />
);
