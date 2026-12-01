"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { DEMO_STEPS } from "../lib/demoScript";
import { canSpeak, hold, hush, speak } from "./narrate";
import { post, sleep } from "./ui";

const INTRO = "Welcome to the Glowleaf guided demo. Eight creators have just been emailed their offers. Watch how the agent handles every reply using fixed rules, with zero AI tokens, and never goes above a creator's maximum fee.";
const OUTRO = "That's all eight creators resolved. Three deals are confirmed, one is waiting on the manager, and the manager has received the summary email automatically. No one was chased by hand.";
const say = (st: (typeof DEMO_STEPS)[number]) => `${st.title}. ${st.text ? `The creator writes: ${st.text}. ` : ""}${st.caption}`;

/** Plays the scripted scenario against the real API, one visible step at a time. */
export function useDemo(opts: { select: (inv: string) => void; reload: () => Promise<void>; prepare: () => Promise<void> }) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [idx, setIdx] = useState(0);
  const [fast, setFast] = useState(false);
  const [voice, setVoiceState] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [presenter, setPresenter] = useState(false); // you narrate: silent, and nothing happens until you advance
  const ref = useRef({ run: 0, idx: 0, paused: false, fast: false, voice: true });
  ref.current.paused = paused; ref.current.fast = fast; ref.current.voice = voice;
  useEffect(() => { try { if (localStorage.getItem("gl-demo-voice") === "off") setVoiceState(false); } catch { /* private mode */ } }, []);
  const setVoice = useCallback((on: boolean) => { setVoiceState(on); if (!on) { hush(); setSpeaking(false); } try { localStorage.setItem("gl-demo-voice", on ? "on" : "off"); } catch { /* private mode */ } }, []);
  useEffect(() => { hold(paused); }, [paused]);

  /** Read a line aloud (or just wait a reading-time when muted). */
  const narrate = useCallback(async (text: string, readMs: number) => {
    if (ref.current.voice && canSpeak()) { setSpeaking(true); await speak(text, ref.current.fast ? 1.25 : 1); setSpeaking(false); }
    else await sleep(readMs * (ref.current.fast ? 0.45 : 1));
  }, []);

  const exec = useCallback(async (i: number) => {
    const st = DEMO_STEPS[i];
    opts.select(st.inv);
    await (st.kind === "reply" ? post("/api/reply", { invite_id: st.inv, text: st.text }) : post("/api/silence", { invite_id: st.inv }));
    await opts.reload();
  }, [opts]);

  const loop = useCallback(async (run: number) => {
    while (ref.current.run === run && ref.current.idx < DEMO_STEPS.length) {
      if (ref.current.paused) { await sleep(150); continue; }
      const i = ref.current.idx, k = ref.current.fast ? 0.45 : 1;
      opts.select(DEMO_STEPS[i].inv);
      await narrate(say(DEMO_STEPS[i]), 2300);
      if (ref.current.run !== run) return;
      if (ref.current.paused) continue; // paused while reading: re-check before acting
      await exec(i);
      ref.current.idx = i + 1; setIdx(i + 1);
      await sleep(1500 * k);
    }
    if (ref.current.run === run) await narrate(OUTRO, 0);
  }, [exec, narrate, opts]);

  const start = useCallback(async (manual = false) => {
    const run = ++ref.current.run;
    hush(); setSpeaking(false);
    await opts.prepare();
    ref.current.idx = 0; setIdx(0); setPaused(false); setPresenter(manual); setActive(true);
    if (manual) { opts.select(DEMO_STEPS[0].inv); return; } // presenter mode: wait for the first "next"
    (async () => { await narrate(INTRO, 0); if (ref.current.run === run) loop(run); })();
  }, [loop, narrate, opts]);

  const next = useCallback(async () => {
    const i = ref.current.idx; if (i >= DEMO_STEPS.length) return;
    hush(); setSpeaking(false);
    await exec(i); ref.current.idx = i + 1; setIdx(i + 1);
    if (i + 1 < DEMO_STEPS.length) opts.select(DEMO_STEPS[i + 1].inv);
  }, [exec, opts]);

  const stop = useCallback(() => { ref.current.run++; hush(); setSpeaking(false); setActive(false); }, []);
  useEffect(() => () => { ref.current.run++; hush(); }, []);
  return { active, paused, setPaused, idx, fast, setFast, voice, setVoice, speaking, presenter, start, next, stop, total: DEMO_STEPS.length };
}

export function DemoDirector({ d, openOutbox }: { d: ReturnType<typeof useDemo>; openOutbox: () => void }) {
  if (!d.active) return null;
  const done = d.idx >= d.total, st = DEMO_STEPS[Math.min(d.idx, d.total - 1)];
  return (
    <div className="pop fixed inset-x-3 bottom-4 z-30 mx-auto max-w-xl lg:left-auto lg:right-6 lg:mx-0 lg:w-[460px] rounded-2xl border border-ink/10 bg-surface/90 p-4 shadow-2xl backdrop-blur-xl">
      <div className="mb-3 flex gap-1">{Array.from({ length: d.total }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i < d.idx ? "bg-brandbg" : i === d.idx && !done ? "animate-pulse bg-[#52B788]" : "bg-ink/10"}`} />)}</div>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-brand">{done ? "Demo complete" : `Step ${d.idx + 1} of ${d.total} · ${st.inv}`}{d.speaking && <span className="flex h-3 items-end gap-0.5" aria-label="Speaking">{[0, 1, 2, 3].map((b) => <span key={b} className="w-0.5 animate-pulse rounded bg-brand" style={{ height: `${6 + ((b * 5) % 7)}px`, animationDelay: `${b * 120}ms` }} />)}</span>}</p>
          <p className="mt-0.5 font-semibold">{done ? "Every creator resolved, summary sent" : st.title}</p>
          <p className="mt-1 text-sm leading-snug text-ink/75">{done ? "All eight negotiations ended in a final state with zero LLM tokens, and the manager received the summary email automatically." : st.caption}</p>
          {!done && st.text && <p className="mt-2 rounded-lg bg-ink/[0.04] px-3 py-1.5 text-sm italic text-ink/80">“{st.text}”</p>}
        </div>
        <button className="rounded-full p-1 hover:bg-ink/5" onClick={d.stop} aria-label="Close demo"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {done ? <><button className="btn-primary !py-1 !text-xs" onClick={openOutbox}><Bell className="h-3.5 w-3.5" /> Open manager outbox</button><button className="btn !py-1 !text-xs" onClick={() => d.start(d.presenter)}><RotateCcw className="h-3.5 w-3.5" /> Replay</button>{!d.presenter && <button className="btn !py-1 !text-xs" aria-pressed={d.voice} onClick={() => d.setVoice(!d.voice)}>{d.voice ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}{d.voice ? "Voice on" : "Voice off"}</button>}</> : <>
          {d.presenter
            ? <><button className="btn-primary !py-1 !text-xs" onClick={d.next}><SkipForward className="h-3.5 w-3.5" /> Next step <kbd className="rounded bg-white/20 px-1 font-mono">→</kbd></button><span className="text-xs text-ink/65">Presenter mode: you talk, press → or Space to continue</span></>
            : <><button className="btn-primary !py-1 !text-xs" onClick={() => d.setPaused(!d.paused)}>{d.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}{d.paused ? "Resume" : "Pause"}</button>
          <button className="btn !py-1 !text-xs" onClick={d.next}><SkipForward className="h-3.5 w-3.5" /> Next step</button></>}
          {!d.presenter && <button className="btn !py-1 !text-xs" aria-pressed={d.voice} onClick={() => d.setVoice(!d.voice)} title="Spoken narration">{d.voice ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}{d.voice ? "Voice on" : "Voice off"}</button>}
          {!d.presenter && <label className="ml-auto flex items-center gap-1.5 text-xs text-ink/70"><input type="checkbox" checked={d.fast} onChange={(e) => d.setFast(e.target.checked)} /> Fast</label>}</>}
      </div>
    </div>
  );
}
