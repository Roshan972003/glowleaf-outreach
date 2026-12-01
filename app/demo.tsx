"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Pause, Play, RotateCcw, SkipForward, X } from "lucide-react";
import { DEMO_STEPS } from "../lib/demoScript";
import { post, sleep } from "./ui";

/** Plays the scripted scenario against the real API, one visible step at a time. */
export function useDemo(opts: { select: (inv: string) => void; reload: () => Promise<void>; prepare: () => Promise<void> }) {
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [idx, setIdx] = useState(0);
  const [fast, setFast] = useState(false);
  const ref = useRef({ run: 0, idx: 0, paused: false, fast: false });
  ref.current.paused = paused; ref.current.fast = fast;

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
      await sleep(2300 * k);
      if (ref.current.run !== run) return;
      if (ref.current.paused) continue; // paused while reading: re-check before acting
      await exec(i);
      ref.current.idx = i + 1; setIdx(i + 1);
      await sleep(1500 * k);
    }
  }, [exec, opts]);

  const start = useCallback(async () => {
    const run = ++ref.current.run;
    await opts.prepare();
    ref.current.idx = 0; setIdx(0); setPaused(false); setActive(true);
    loop(run);
  }, [loop, opts]);

  const next = useCallback(async () => {
    const i = ref.current.idx; if (i >= DEMO_STEPS.length) return;
    await exec(i); ref.current.idx = i + 1; setIdx(i + 1);
    if (i + 1 < DEMO_STEPS.length) opts.select(DEMO_STEPS[i + 1].inv);
  }, [exec, opts]);

  const stop = useCallback(() => { ref.current.run++; setActive(false); }, []);
  useEffect(() => () => { ref.current.run++; }, []);
  return { active, paused, setPaused, idx, fast, setFast, start, next, stop, total: DEMO_STEPS.length };
}

export function DemoDirector({ d, openOutbox }: { d: ReturnType<typeof useDemo>; openOutbox: () => void }) {
  if (!d.active) return null;
  const done = d.idx >= d.total, st = DEMO_STEPS[Math.min(d.idx, d.total - 1)];
  return (
    <div className="pop fixed inset-x-3 bottom-4 z-30 mx-auto max-w-xl lg:left-auto lg:right-6 lg:mx-0 lg:w-[460px] rounded-2xl border border-black/10 bg-white/90 p-4 shadow-2xl backdrop-blur-xl">
      <div className="mb-3 flex gap-1">{Array.from({ length: d.total }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i < d.idx ? "bg-[#1B4332]" : i === d.idx && !done ? "animate-pulse bg-[#52B788]" : "bg-black/10"}`} />)}</div>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1B4332]">{done ? "Demo complete" : `Step ${d.idx + 1} of ${d.total} · ${st.inv}`}</p>
          <p className="mt-0.5 font-semibold">{done ? "Every creator resolved, summary sent" : st.title}</p>
          <p className="mt-1 text-sm leading-snug text-black/65">{done ? "All eight negotiations ended in a final state with zero LLM tokens, and the manager received the pipe-delimited summary automatically." : st.caption}</p>
          {!done && st.text && <p className="mt-2 rounded-lg bg-black/[0.04] px-3 py-1.5 text-sm italic text-black/70">“{st.text}”</p>}
        </div>
        <button className="rounded-full p-1 hover:bg-black/5" onClick={d.stop} aria-label="Close demo"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {done ? <><button className="btn-primary !py-1 !text-xs" onClick={openOutbox}><Bell className="h-3.5 w-3.5" /> Open manager outbox</button><button className="btn !py-1 !text-xs" onClick={d.start}><RotateCcw className="h-3.5 w-3.5" /> Replay</button></> : <>
          <button className="btn-primary !py-1 !text-xs" onClick={() => d.setPaused(!d.paused)}>{d.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}{d.paused ? "Resume" : "Pause"}</button>
          <button className="btn !py-1 !text-xs" onClick={d.next}><SkipForward className="h-3.5 w-3.5" /> Next step</button>
          <label className="ml-auto flex items-center gap-1.5 text-xs text-black/55"><input type="checkbox" checked={d.fast} onChange={(e) => d.setFast(e.target.checked)} /> Fast</label></>}
      </div>
    </div>
  );
}
