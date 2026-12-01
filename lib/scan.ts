import { checkSilence } from "./engine";
import { syncInbox } from "./inboxScanner";
import { BUSY, db, exclusive, flush, hydrate, isLocked, lock, renew, unlock, withStateLock } from "./store";
import { isTerminal } from "./stateMachine";

const SIX_HOURS = 6 * 3600_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Is there still something for the scanner to do (any real, unfinished campaign)? Demo data never needs scanning. */
export const hasWork = () => db().batches.some((b) => b.status === "ACTIVE" && !b.demo && b.threads.some((t) => !isTerminal(t)) && Date.now() - Date.parse(b.createdAt) < SIX_HOURS);

/** One scan: read new creator replies, answer them, apply the silence timers. Safe to call from anywhere at any time. */
export async function scanOnce() {
  const token = await lock("scan", 55_000);   // only one scan at a time across all servers, so nobody is ever answered twice
  if (!token) return { ok: true, skipped: true, checked: 0, processed: 0, silenceActions: 0, more: true };
  try {
    // Hold the global write lock for the whole read-modify-write; if an upload or reply is mid-flight, skip and try again in 5 s.
    const out = await exclusive(() => withStateLock(async () => {
      await hydrate();
      const r = await syncInbox().catch((e) => ({ checked: 0, processed: 0, error: (e as Error).message }));
      const silenceActions = await checkSilence().catch(() => 0);
      db().lastScanAt = new Date().toISOString();
      await flush();
      return { ok: !("error" in r), ...r, silenceActions, more: hasWork() };
    }, 0));
    return out === BUSY ? { ok: true, skipped: true, checked: 0, processed: 0, silenceActions: 0, more: true } : out;
  } finally { await unlock("scan", token); }
}

const authHeader = () => (process.env.CRON_SECRET ? { Authorization: `Bearer ${process.env.CRON_SECRET}` } : undefined);
/** Start (or re-start) the background scanner in a fresh serverless invocation. */
export async function kickLoop(origin: string) {
  await fetch(`${origin}/api/cron/sync?loop=1`, { headers: authHeader(), cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
}

/**
 * Background scanner for serverless hosting: scans every 5 s for ~48 s, then hands over to a new invocation, and keeps going
 * until the campaign is finished. A lease guarantees a single chain even if cron, the page and an upload all try to start one.
 */
export async function scanLoop(origin: string) {
  const lease = await lock("loop", 90_000);
  if (!lease) return;
  const end = Date.now() + 48_000;
  let more = true;
  try {
    while (more && Date.now() < end) {
      more = (await scanOnce()).more;
      if (!more) break;
      await renew("loop", lease, 90_000);
      await sleep(5000);
    }
  } finally { await unlock("loop", lease); }
  if (more) await kickLoop(origin);
}

export const loopRunning = () => isLocked("loop");
