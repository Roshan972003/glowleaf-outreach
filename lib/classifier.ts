import Anthropic from "@anthropic-ai/sdk";
import type { Classification, Intent } from "./types";

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
const UNIT = /^\s*(reels?|stor(?:y|ies)|posts?|videos?|days?|weeks?|months?|followers?|views?|%|x\b)/i;
const AUDIENCE = /^\s*(followers?|subs(?:cribers)?|views?|likes?|reach|impressions|engagement)/i;      // "50k followers" is not a fee
const OTHER = /\b(other (brands?|offers?|campaigns?|clients?)|another (brand|offer|client)|elsewhere|offered|offers? (of|at|from)|competitors?|they (pay|paid)|brands? (pay|paid|pays)|usually (get|paid)|last (campaign|time|brand))\b/i; // numbers about other deals are not the ask

/** Extract the last monetary amount: 12000, 12,500, 12.5k, ₹14000, 1.2 lakh. */
export function extractFee(text: string): number | null {
  const re = /(₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l\b)?/gi;
  let fee: number | null = null, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const marked = !!(m[1] || m[3]);
    let n = parseFloat(m[2].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    const unit = (m[3] || "").toLowerCase();
    if (unit === "k") n *= 1000; else if (unit) n *= 100000;
    const after = text.slice(m.index + m[0].length);
    if (AUDIENCE.test(after)) continue;
    const clause = text.slice(0, m.index).split(/[,;.!?]|\bbut\b|\bhowever\b|—/i).pop() || "";
    if (OTHER.test(clause)) continue;
    const before = text.slice(Math.max(0, m.index - 8), m.index).toLowerCase();
    if (!marked) {
      if (n < 1000 || UNIT.test(after)) continue;                            // "2 stories", "30 days"
      if (n >= 2000 && n <= 2100 && !m[2].includes(",")) continue;            // years
      if (new RegExp(`(${MONTHS})\\w*\\.?\\s*$`).test(before)) continue;      // "Dec 2026"
    }
    if (n >= 100) fee = Math.round(n);
  }
  return fee;
}

const OPT_OUT = /(do not|don'?t|dont|never|stop|please don'?t|kindly don'?t|no more)\s+(\w+\s+)?(e-?mail|email(ing)?|contact(ing)?|message|messaging|write|writing|reach)|unsubscribe|remove me|take me off|not to be contacted/i;
const SCOPE: [RegExp, string][] = [
  [/exclusiv/i, "Exclusivity request"],
  [/whitelist|white-list|partnership ads?|spark ads?|boost(ing)? (the )?(post|content)/i, "Whitelisting / partnership ads"],
  [/paid (ad|media|promotion|usage)|ad rights|ads? usage|run(ning)? (it )?as (an )?ads?|usage rights?|content rights?|licen[cs]e|licensing|in perpetuity|perpetual/i, "Paid ad / usage rights"],
  [/(extra|additional|more|another|add(ing)?)\s+(\d+\s+)?(reels?|stor(y|ies)|posts?|videos?|deliverables?|youtube|shorts?|tiktoks?)|raw (footage|files)|\bbundle\b/i, "Extra / out-of-brief deliverables"],
];
const DECLINE = /\b(not interested|no thanks?|no thank you|pass on|i\'?ll pass|i will pass|i decline|declining|not (going|able) to (do|take|participate)|will not be (able|participating)|i(?:'| a)?m passing|decline|unable|can'?t do|cannot|won'?t be able|not able|not available|not for me|will have to say no|unfortunately|rather not|isn'?t (a )?fit)\b|^\s*no[\s.!,]*$/i;
const STRONG = /\b(yes|yeah|yep|yup|sure|agreed?|deal|confirm(ed)?|sounds (good|great|perfect|fine)|works for me|happy to|glad to|gladly|i accept|accepted|let'?s do (it|this)|count me in|i'?m in|i'?m on board|on board|go ahead|fine by me|absolutely|definitely|of course|love to|would love to|i'?d love to)\b/i;
const WEAK = /\b(okay|ok|fine)\b/i; // only counts as a yes in a very short reply
const HEDGE = /\b(but|however|if|unless|depends|maybe|not sure|let me|let's see|think|check|will see|get back|first)\b/i;
const ACCEPT = { test: (t: string) => STRONG.test(t) || (WEAK.test(t) && t.split(/\s+/).length <= 6) };

export function fastClassify(text: string): Classification {
  const t = text.replace(/\s+/g, " ").trim();
  const fee = extractFee(t);
  const out = (intent: Intent, scope: string | null = null): Classification => ({ intent, proposed_fee: fee, scope_issue: scope });
  if (OPT_OUT.test(t)) return out("opt_out");
  const scope = SCOPE.find(([r]) => r.test(t));
  if (scope) return out("out_of_scope", scope[1]);
  if (fee != null) return out(ACCEPT.test(t) && !/\b(but|however|need|want|can you|could you|would you|instead|rate|charge)\b/i.test(t) ? "accept" : "counter");
  if (DECLINE.test(t)) return out("decline");
  if (ACCEPT.test(t) && !HEDGE.test(t)) return out("accept");
  return out("unclear");
}

const INTENTS: Intent[] = ["accept", "counter", "decline", "unclear", "opt_out", "out_of_scope"];

const PROMPT = 'Classify a creator\'s email reply to a fee offer. JSON only: {"intent":"accept|counter|decline|unclear|opt_out|out_of_scope","fee":number|null,"scope":string|null}';
const asResult = (raw: string, tokens: number) => {
  const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  const intent: Intent = INTENTS.includes(j.intent) ? j.intent : "unclear";
  const fee = typeof j.fee === "number" && j.fee > 0 ? Math.round(j.fee) : null;
  return { result: { intent, proposed_fee: fee, scope_issue: typeof j.scope === "string" ? j.scope : intent === "out_of_scope" ? "Out-of-brief request" : null } as Classification, tokens };
};

/** Is an AI fallback configured? Claude Haiku (ANTHROPIC_API_KEY) wins; Gemini (GEMINI_API_KEY) is the alternative. */
export const llmProvider = () => (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.GEMINI_API_KEY ? "gemini" : null);

/** Fast path first (0 tokens); the AI only for `unclear` when a key exists. Returns exact tokens used. */
export async function classify(text: string, currentOffer: number): Promise<{ result: Classification; tokens: number }> {
  const fast = fastClassify(text);
  const provider = llmProvider();
  if (fast.intent !== "unclear" || !provider) return { result: fast, tokens: 0 };
  const user = `Offer: ${currentOffer}\nReply: ${text.slice(0, 600)}`;
  try {
    if (provider === "gemini") {
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ systemInstruction: { parts: [{ text: PROMPT }] }, contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { maxOutputTokens: 80, temperature: 0, responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } } }),
      });
      if (!r.ok) return { result: fast, tokens: 0 };
      const j = await r.json();
      const u = j.usageMetadata ?? {};
      return asResult(j.candidates?.[0]?.content?.parts?.[0]?.text ?? "", (u.promptTokenCount ?? 0) + (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0));
    }
    const res = await new Anthropic().messages.create({ model: "claude-haiku-4-5-20251001", max_tokens: 60, system: PROMPT, messages: [{ role: "user", content: user }] });
    return asResult(res.content[0]?.type === "text" ? res.content[0].text : "", res.usage.input_tokens + res.usage.output_tokens);
  } catch {
    return { result: fast, tokens: 0 };
  }
}
