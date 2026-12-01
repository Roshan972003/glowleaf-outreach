// Spoken narration for the guided demo, using the browser's built-in speech engine (no API, no cost).
const supported = () => typeof window !== "undefined" && "speechSynthesis" in window;
export const canSpeak = supported;

/** Best available English voice: Indian, then British, then US; "natural/neural" voices first. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang === "en-IN" ? 30 : v.lang === "en-GB" ? 20 : v.lang === "en-US" ? 15 : 5) +
    (/natural|neural|premium|enhanced/i.test(v.name) ? 25 : 0) + (/google|samantha|daniel|rishi|veena|serena|karen|moira/i.test(v.name) ? 10 : 0);
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en")).sort((a, b) => score(b) - score(a))[0];
}

/** Make on-screen text read well aloud. */
export const spoken = (s: string) => s
  .replace(/₹\s?(\d+(?:\.\d+)?)\s?k\b/gi, "$1 thousand rupees").replace(/₹\s?([\d,]+)/g, "$1 rupees").replace(/INV-0*(\d+)/gi, "invitation $1").replace(/NO_RESPONSE/g, "no response")
  .replace(/(\d+(?:\.\d+)?)k\b/gi, "$1 thousand").replace(/([.!?])\.+/g, "$1").replace(/\s+/g, " ").trim();

/** Speaks and resolves when done. A silent or missing engine can never stall the demo (safety timeout). */
export function speak(text: string, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (!supported()) return resolve();
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(spoken(text));
    const v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = rate;
    let done = false;
    const fin = () => { if (!done) { done = true; clearTimeout(t); resolve(); } };
    const t = setTimeout(fin, Math.max(4000, (text.length * 95) / rate + 2500));
    u.onend = fin; u.onerror = fin;
    synth.speak(u);
  });
}
export const hush = () => { if (supported()) window.speechSynthesis.cancel(); };
export const hold = (on: boolean) => { if (supported()) (on ? window.speechSynthesis.pause() : window.speechSynthesis.resume()); };
