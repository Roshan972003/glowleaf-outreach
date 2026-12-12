import fs from "node:fs";
import path from "node:path";
import type { Batch, DB } from "./types";

// Storage: Upstash Redis (REST) when its env vars exist (durable across deploys and instances), else a JSON file
// (./data/db.json locally; /tmp on Vercel, which is ephemeral, so add the Upstash integration there).
const KEY = "glowleaf:db";
const kvUrl = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const kvToken = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const hasKv = () => !!(kvUrl() && kvToken());
export async function kv(args: unknown[]) {
  const r = await fetch(kvUrl(), { method: "POST", headers: { Authorization: `Bearer ${kvToken()}`, "Content-Type": "application/json" }, body: JSON.stringify(args), cache: "no-store" });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j.result as string | null;
}
const FILE = process.env.VERCEL ? "/tmp/glowleaf-db.json" : path.join(process.cwd(), "data", "db.json");
const empty = (): DB => ({ batches: [], emails: [], doNotContact: [], nextId: 1, settings: { host: "", port: 587, secure: false, user: "", pass: "", from: "" },
  google: { client_id: "", client_secret: "", access_token: "", refresh_token: "", expiry_date: 0, connected_email: "", state: "" }, mode: "sim", silence: "45min", // 45 min to the reminder, 45 more to NO_RESPONSE: inside the 2-hour target
  seen: [], ignored: [], audit: [], ignoredCount: 0 });

// shortcut: single in-memory copy persisted synchronously; fine for one local user, not for multi-process.
const g = globalThis as unknown as { __db?: DB; __dirty?: boolean; __chain?: Promise<unknown>; __locks?: Record<string, { token: string; exp: number }> };
/** Loads saved state. Older data had a single `batch`; it becomes the first entry of `batches`. */
const merge = (saved: Partial<DB> & { batch?: Batch | null }): DB => {
  const d = { ...empty(), ...saved, google: { ...empty().google, ...saved.google } } as DB & { batch?: unknown };
  if (!Array.isArray(saved.batches)) {
    const b = saved.batch;
    d.batches = b ? [b] : [];
    if (b) { b.threads.forEach((t) => { t.batch_id ||= b.id; }); d.emails.forEach((e) => { e.batch_id ||= b.id; }); }
  }
  delete d.batch;
  return d;
};

export function db(): DB {
  if (!g.__db) {
    try { g.__db = merge(JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch { g.__db = empty(); }
  }
  return g.__db!;
}
export function save() {
  if (hasKv()) { g.__dirty = true; return; } // written once per request by flush()
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(db(), null, 2));
  } catch (e) { console.error("db save failed:", (e as Error).message); } // in-memory copy keeps working
}

/** Load the latest shared state from Redis (no-op for the file store). */
export async function hydrate() {
  if (!hasKv()) return;
  try { const raw = await kv(["GET", KEY]); g.__db = raw ? merge(JSON.parse(raw)) : g.__db ?? empty(); }
  catch (e) { console.error("kv load failed:", (e as Error).message); } // keep the in-memory copy
}
/** Persist this request's changes to Redis in one write. */
export async function flush() {
  if (!hasKv() || !g.__dirty) return;
  g.__dirty = false;
  let json = JSON.stringify(db());
  if (json.length > 900_000) json = JSON.stringify(db(), (k, v) => (k === "html" ? undefined : v)); // stay under the REST body limit
  try { await kv(["SET", KEY, json]); } catch (e) { console.error("kv save failed:", (e as Error).message); }
}
/** Run fn with the shared state to ourselves: one at a time per instance (requests and the background scanner both use this). */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = (g.__chain ?? Promise.resolve()).then(fn);
  g.__chain = run.then(() => undefined, () => undefined);
  return run;
}
/**
 * Run fn while holding the one global write lock, so only a single request or scan anywhere (any server instance) can change the
 * saved data at a time. Without it two overlapping writers each save their own stale copy and one silently erases the other
 * (e.g. an upload and the background scanner). waitMs = 0 means "skip if busy".
 */
export async function withStateLock<T>(fn: () => Promise<T>, waitMs = 50_000): Promise<T | typeof BUSY> {
  const end = Date.now() + waitMs;
  let token: string | null;
  while (!(token = await lock("state", 90_000))) {
    if (Date.now() >= end) return BUSY;
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 160));
  }
  try { return await fn(); } finally { await unlock("state", token); }
}
export const BUSY = Symbol("busy");

/**
 * Wrap a route handler. Writers (the default) take the global write lock, load the latest data, run, and save once. Read-only
 * handlers just load the latest data.
 */
export function api(h: (req: Request) => Promise<Response>, opts: { readOnly?: boolean } = {}) {
  const run = async (req: Request) => { await hydrate(); try { return await h(req); } catch (e) { return Response.json({ error: "Unexpected error: " + (e as Error).message }, { status: 500 }); } finally { if (!opts.readOnly) await flush(); } };
  return (req: Request) => exclusive(async () => {
    if (opts.readOnly) return run(req);
    const r = await withStateLock(() => run(req));
    return r === BUSY ? Response.json({ error: "The server is busy with another request. Please retry in a few seconds." }, { status: 503, headers: { "Retry-After": "3" } }) : r;
  });
}

// Cross-instance locks (Redis SET NX PX; in-process map when there is no Redis).
const lockKey = (n: string) => `glowleaf:lock:${n}`;
export async function lock(name: string, ttlMs: number): Promise<string | null> {
  const token = crypto.randomUUID();
  if (hasKv()) return (await kv(["SET", lockKey(name), token, "NX", "PX", ttlMs])) === "OK" ? token : null;
  const m = (g.__locks ??= {});
  if (m[name] && m[name].exp > Date.now()) return null;
  m[name] = { token, exp: Date.now() + ttlMs };
  return token;
}
export async function renew(name: string, token: string, ttlMs: number) {
  if (hasKv()) { if ((await kv(["GET", lockKey(name)])) === token) await kv(["SET", lockKey(name), token, "PX", ttlMs]); return; }
  const l = g.__locks?.[name]; if (l?.token === token) l.exp = Date.now() + ttlMs;
}
export async function unlock(name: string, token: string) {
  if (hasKv()) { if ((await kv(["GET", lockKey(name)])) === token) await kv(["DEL", lockKey(name)]); return; }
  if (g.__locks?.[name]?.token === token) delete g.__locks[name];
}
export async function isLocked(name: string) {
  if (hasKv()) return (await kv(["GET", lockKey(name)])) !== null;
  const l = g.__locks?.[name]; return !!l && l.exp > Date.now();
}

export function audit(a: Omit<import("./types").AuditEntry, "id" | "at">) {
  const d = db();
  d.audit.unshift({ id: d.nextId++, at: new Date().toISOString(), ...a, subject: a.subject.slice(0, 80) });
  if (d.audit.length > 300) d.audit.length = 300;
  if (a.kind === "IGNORED") d.ignoredCount++;
}
export function resetDb() { g.__db = empty(); save(); }
