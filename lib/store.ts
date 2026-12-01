import fs from "node:fs";
import path from "node:path";
import type { DB } from "./types";

// Vercel's project root is read-only, so use /tmp there. shortcut: /tmp is per-instance and ephemeral; use a real KV store for durable multi-instance state.
const FILE = process.env.VERCEL ? "/tmp/glowleaf-db.json" : path.join(process.cwd(), "data", "db.json");
const empty = (): DB => ({ batch: null, emails: [], doNotContact: [], nextId: 1, settings: { host: "", port: 587, secure: false, user: "", pass: "", from: "" },
  google: { client_id: "", client_secret: "", access_token: "", refresh_token: "", expiry_date: 0, connected_email: "", state: "" }, mode: "sim", silence: "manual", seen: [], ignored: [], audit: [], ignoredCount: 0 });

// shortcut: single in-memory copy persisted synchronously; fine for one local user, not for multi-process.
const g = globalThis as unknown as { __db?: DB };

export function db(): DB {
  if (!g.__db) {
    try { const saved = JSON.parse(fs.readFileSync(FILE, "utf8")); g.__db = { ...empty(), ...saved, google: { ...empty().google, ...saved.google } }; } catch { g.__db = empty(); }
  }
  return g.__db!;
}
export function save() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(db(), null, 2));
  } catch (e) { console.error("db save failed:", (e as Error).message); } // in-memory copy keeps working
}

export function audit(a: Omit<import("./types").AuditEntry, "id" | "at">) {
  const d = db();
  d.audit.unshift({ id: d.nextId++, at: new Date().toISOString(), ...a, subject: a.subject.slice(0, 80) });
  if (d.audit.length > 300) d.audit.length = 300;
  if (a.kind === "IGNORED") d.ignoredCount++;
}
export function resetDb() { g.__db = empty(); save(); }
