"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, ChevronUp, GripHorizontal, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { DEMO_STEPS } from "../lib/demoScript";
import { canSpeak, hold, hush, speak } from "./narrate";
import { post, sleep } from "./ui";

const INTRO = "Welcome to the Glowleaf guided demo. Eight creators have just been emailed their offers. Watch how the agent handles every reply using fixed rules, with zero AI tokens, and never goes above a creator's maximum fee.";
const OUTRO = "That's all eight creators resolved. Three deals are confirmed, one is waiting on the manager, and the manager has received the summary email automatically. No one was chased by hand.";
const say = (st: (typeof DEMO_STEPS)[number]) => `${st.title}. ${st.text ? `The creator writes: ${st.text}. ` : ""}${st.caption}`;

export type Pace = "slow" | "normal" | "fast";
// read = how long a step stays on screen before it runs (when nobody is speaking); gap = pause after it runs; rate = speech speed
const PACE = { slow: { read: 9000, gap: 2500, rate: 0.92 }, normal: { read: 4500, gap: 1500, rate: 1 }, fast: { read: 2000, gap: 700, rate: 1.25 } };

/**
 * One demo, two ways to watch it. Voice on: it narrates every step and waits for the voice. Voice off (the default): silent,
 * so you can explain it yourself, and → / Space (or Next step) takes over the pace. Stepping by hand pauses auto-play.
 */
export function useDemo(opts: { select: (inv: string) => void; reload: () => Promise<void>; prepare: () => Promise<void>; batchId: () => string | null }) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [idx, setIdx] = useState(0);
  const [pace, setPace] = useState<Pace>("normal");
  const [voice, setVoiceState] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const ref = useRef({ run: 0, idx: 0, paused: false, pace: "normal" as Pace, voice: false, batch: null as string | null });
  ref.current.paused = paused; ref.current.pace = pace; ref.current.voice = voice;
  useEffect(() => { try { if (localStorage.getItem("gl-demo-voice") === "on") setVoiceState(true); } catch { /* private mode */ } }, []);
  const setVoice = useCallback((on: boolean) => { setVoiceState(on); if (!on) { hush(); setSpeaking(false); } try { localStorage.setItem("gl-demo-voice", on ? "on" : "off"); } catch { /* private mode */ } }, []);
  useEffect(() => { hold(paused); }, [paused]);

  /** Read a line aloud, or just let it sit on screen for a reading time. */
  const narrate = useCallback(async (text: string, readMs: number) => {
    const p = PACE[ref.current.pace];
    if (ref.current.voice && canSpeak()) { setSpeaking(true); await speak(text, p.rate); setSpeaking(false); }
    else await sleep(readMs);
  }, []);

  const exec = useCallback(async (i: number) => {
    const st = DEMO_STEPS[i];
    opts.select(st.inv);
    const batch_id = ref.current.batch ?? undefined;
    await (st.kind === "reply" ? post("/api/reply", { invite_id: st.inv, text: st.text, batch_id }) : post("/api/silence", { invite_id: st.inv, batch_id }));
    await opts.reload();
  }, [opts]);

  const loop = useCallback(async (run: number) => {
    while (ref.current.run === run && ref.current.idx < DEMO_STEPS.length) {
      if (ref.current.paused) { await sleep(150); continue; }
      const i = ref.current.idx;
      opts.select(DEMO_STEPS[i].inv);
      await narrate(say(DEMO_STEPS[i]), PACE[ref.current.pace].read);
      if (ref.current.run !== run) return;
      if (ref.current.paused || ref.current.idx !== i) continue; // paused or stepped by hand while reading: re-check before acting
      await exec(i);
      ref.current.idx = i + 1; setIdx(i + 1);
      await sleep(PACE[ref.current.pace].gap);
    }
    if (ref.current.run === run && ref.current.voice) await narrate(OUTRO, 0);
  }, [exec, narrate, opts]);

  const start = useCallback(async () => {
    const run = ++ref.current.run;
    hush(); setSpeaking(false);
    await opts.prepare();
    ref.current.batch = opts.batchId();
    ref.current.idx = 0; setIdx(0); setPaused(false); setActive(true);
    (async () => { if (ref.current.voice) await narrate(INTRO, 0); if (ref.current.run === run) loop(run); })();
  }, [loop, narrate, opts]);

  /** Run the next step right now. Doing this by hand pauses auto-play so you stay in control. */
  const next = useCallback(async () => {
    const i = ref.current.idx; if (i >= DEMO_STEPS.length) return;
    ref.current.paused = true; setPaused(true);
    hush(); setSpeaking(false);
    ref.current.idx = i + 1; setIdx(i + 1); // claim the step first so the auto loop can't run it twice
    await exec(i);
    if (i + 1 < DEMO_STEPS.length) opts.select(DEMO_STEPS[i + 1].inv);
  }, [exec, opts]);

  const stop = useCallback(() => { ref.current.run++; hush(); setSpeaking(false); setActive(false); }, []);
  useEffect(() => () => { ref.current.run++; hush(); }, []);
  return { active, paused, setPaused, idx, pace, setPace, voice, setVoice, speaking, start, next, stop, total: DEMO_STEPS.length };
}

type Pos = { x: number; y: number };
const POS_KEY = "gl-demo-pos";

export function DemoDirector({ d, openOutbox }: { d: ReturnType<typeof useDemo>; openOutbox: () => void }) {
  const [pos, setPos] = useState<Pos | null>(null);   // null = default dock (bottom right)
  const [mini, setMini] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<Pos | null>(null);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(POS_KEY) || "null"); if (v && typeof v.x === "number") setPos(v); } catch { /* private mode */ } }, []);
  const clamp = useCallback((p: Pos): Pos => {
    const w = box.current?.offsetWidth ?? 360, h = box.current?.offsetHeight ?? 200;
    return { x: Math.min(Math.max(8, p.x), Math.max(8, window.innerWidth - w - 8)), y: Math.min(Math.max(8, p.y), Math.max(8, window.innerHeight - h - 8)) };
  }, []);
  useEffect(() => { // keep it on screen if the window shrinks
    const fit = () => setPos((p) => (p ? clamp(p) : p));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [clamp]);
  const down = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); grab.current = { x: e.clientX - r.left, y: e.clientY - r.top }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => { if (grab.current) setPos(clamp({ x: e.clientX - grab.current.x, y: e.clientY - grab.current.y })); };
  const up = () => { if (grab.current) { grab.current = null; try { if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch { /* private mode */ } } };
  const home = () => { setPos(null); try { localStorage.removeItem(POS_KEY); } catch { /* private mode */ } };

  if (!d.active) return null;
  const done = d.idx >= d.total, st = DEMO_STEPS[Math.min(d.idx, d.total - 1)];
  const VoiceBtn = (
    <button className="btn !py-1 !text-xs" aria-pressed={d.voice} onClick={() => d.setVoice(!d.voice)} title="Spoken narration (off = you explain it yourself)">
      {d.voice ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}{d.voice ? "Voice on" : "Voice off"}
    </button>
  );
  return (
    <div ref={box} role="region" aria-label="Demo controls"
      style={pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto", margin: 0, width: "min(480px, calc(100vw - 16px))" } : undefined}
      className={`pop fixed z-30 rounded-2xl border border-ink/10 bg-surface/90 p-4 pt-2 shadow-2xl backdrop-blur-xl ${pos ? "" : "inset-x-3 bottom-4 mx-auto max-w-xl lg:left-auto lg:right-6 lg:mx-0 lg:w-[480px]"}`}>
      <div className="mb-1 flex items-center">
        <div role="button" tabIndex={-1} aria-label="Drag to move the demo panel (double-click to reset)" title="Drag to move · double-click to reset" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={home}
          className="flex flex-1 cursor-grab touch-none select-none justify-center py-1 text-ink/45 hover:text-ink/70 active:cursor-grabbing"><GripHorizontal className="h-4 w-4" /></div>
        <button className="rounded-full p-1 hover:bg-ink/5" onClick={() => setMini(!mini)} aria-label={mini ? "Expand demo panel" : "Collapse demo panel"} aria-expanded={!mini}>{mini ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
        <button className="rounded-full p-1 hover:bg-ink/5" onClick={d.stop} aria-label="Close demo"><X className="h-4 w-4" /></button>
      </div>
      {mini ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-sm"><b className="text-brand">{done ? "Done" : `${d.idx + 1}/${d.total}`}</b> · {done ? "Every creator resolved" : st.title}</p>
          {done ? <button className="btn-primary !py-1 !text-xs" onClick={openOutbox}><Bell className="h-3.5 w-3.5" /> Outbox</button> : <>
            <button className="btn-primary !py-1 !text-xs" onClick={() => d.setPaused(!d.paused)} aria-label={d.paused ? "Resume" : "Pause"}>{d.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}</button>
            <button className="btn !py-1 !text-xs" onClick={d.next} aria-label="Next step"><SkipForward className="h-3.5 w-3.5" /></button></>}
        </div>
      ) : <>
      <div className="mb-3 flex gap-1">{Array.from({ length: d.total }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i < d.idx ? "bg-brandbg" : i === d.idx && !done ? "animate-pulse bg-[#52B788]" : "bg-ink/10"}`} />)}</div>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-brand">{done ? "Demo complete" : `Step ${d.idx + 1} of ${d.total} · ${st.inv}`}{d.speaking && <span className="flex h-3 items-end gap-0.5" aria-label="Speaking">{[0, 1, 2, 3].map((b) => <span key={b} className="w-0.5 animate-pulse rounded bg-brand" style={{ height: `${6 + ((b * 5) % 7)}px`, animationDelay: `${b * 120}ms` }} />)}</span>}</p>
          <p className="mt-0.5 font-semibold">{done ? "Every creator resolved, summary sent" : st.title}</p>
          <p className="mt-1 text-sm leading-snug text-ink/75">{done ? "All eight negotiations ended in a final state with zero LLM tokens, and the manager received the summary email automatically." : st.caption}</p>
          {!done && st.text && <p className="mt-2 rounded-lg bg-ink/[0.04] px-3 py-1.5 text-sm italic text-ink/80">“{st.text}”</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {done ? <>
          <button className="btn-primary !py-1 !text-xs" onClick={openOutbox}><Bell className="h-3.5 w-3.5" /> Open manager outbox</button>
          <button className="btn !py-1 !text-xs" onClick={() => d.start()}><RotateCcw className="h-3.5 w-3.5" /> Replay</button>{VoiceBtn}
        </> : <>
          <button className="btn-primary !py-1 !text-xs" onClick={() => d.setPaused(!d.paused)}>{d.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}{d.paused ? "Resume" : "Pause"}</button>
          <button className="btn !py-1 !text-xs" onClick={d.next}><SkipForward className="h-3.5 w-3.5" /> Next <kbd className="rounded bg-ink/10 px-1 font-mono">→</kbd></button>
          {VoiceBtn}
          <div className="seg ml-auto" role="group" aria-label="Demo pace">{(["slow", "normal", "fast"] as const).map((p) => <button key={p} data-on={d.pace === p} aria-pressed={d.pace === p} onClick={() => d.setPace(p)}>{p[0].toUpperCase() + p.slice(1)}</button>)}</div>
        </>}
      </div>
      {!done && !d.voice && <p className="mt-2 text-[11px] text-ink/60">Silent: explain it in your own words. Press → or Space for the next step; it pauses so you set the pace. Drag the grip at the top to move this panel.</p>}
      </>}
    </div>
  );
}
