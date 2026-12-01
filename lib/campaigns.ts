import { db } from "./store";
import { isTerminal } from "./stateMachine";
import type { Batch, Thread } from "./types";

export const MAX_BATCHES = 40;
export const findBatch = (id?: string | null) => (id ? db().batches.find((b) => b.id === id) : undefined);
export const latestBatch = (): Batch | undefined => db().batches[db().batches.length - 1];
export const batchOf = (t: Thread) => findBatch(t.batch_id);
/** Campaigns the scanner and timers work on: real, not finished validating-away, not demo. */
export const liveBatches = () => db().batches.filter((b) => b.status === "ACTIVE" && !b.demo);

/**
 * Find an invitation. With a batch id it is exact. Without one (older scripts, the old demo client) the newest campaign wins,
 * preferring one that is still unfinished, so two uploads that reuse INV-001 never mix.
 */
export function findThread(inviteId: string, batchId?: string): { batch: Batch; thread: Thread } | undefined {
  const want = inviteId.toLowerCase();
  const pool = batchId ? [findBatch(batchId)].filter((b): b is Batch => !!b) : [...db().batches].reverse();
  for (const unfinishedOnly of batchId ? [false] : [true, false]) {
    for (const b of pool) { const t = b.threads.find((x) => x.invite_id.toLowerCase() === want); if (t && (!unfinishedOnly || !isTerminal(t))) return { batch: b, thread: t }; }
  }
  return undefined;
}

/** Keep the last MAX_BATCHES uploads (and only their emails). */
export function pruneBatches() {
  const d = db();
  while (d.batches.length > MAX_BATCHES) d.batches.shift();
  const keep = new Set(d.batches.map((b) => b.id));
  d.emails = d.emails.filter((e) => !e.batch_id || keep.has(e.batch_id));
}

export function summarize(b: Batch) {
  const resolved = b.threads.filter(isTerminal).length;
  return { id: b.id, createdAt: b.createdAt, status: b.status, demo: !!b.demo, total: b.threads.length, resolved, complete: b.threads.length > 0 && resolved === b.threads.length, confirmed: b.threads.filter((t) => t.state === "CONFIRMED").length, campaigns: [...new Set(b.threads.map((t) => t.inv.campaign))] };
}
