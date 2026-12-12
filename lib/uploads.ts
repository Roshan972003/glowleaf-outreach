import fs from "node:fs";
import path from "node:path";
import { hasKv, kv } from "./store";

// Archive of every uploaded workbook, kept apart from the campaign data so that deleting a campaign never loses the original file.
// Upstash Redis when configured (payload kept 90 days, newest 50 listed), otherwise files (./data/uploads, or /tmp on Vercel).
export interface UploadMeta { id: string; at: string; name: string; size: number; batch_id: string; status: string }
const TTL = 90 * 24 * 3600, KEEP = 50;
const DIR = process.env.VERCEL ? "/tmp/glowleaf-uploads" : path.join(process.cwd(), "data", "uploads");

/** Best effort: archiving must never make an upload fail. */
export async function saveUpload(buf: Buffer, m: Omit<UploadMeta, "id" | "at" | "size">): Promise<void> {
  try {
    const meta: UploadMeta = { id: `U${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), size: buf.length, ...m, name: (m.name || "workbook.xlsx").slice(0, 120) };
    if (hasKv()) {
      await kv(["SET", `glowleaf:up:${meta.id}`, buf.toString("base64"), "EX", TTL]);
      await kv(["LPUSH", "glowleaf:ups", JSON.stringify(meta)]);
      await kv(["LTRIM", "glowleaf:ups", 0, KEEP - 1]);
    } else {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(path.join(DIR, `${meta.id}.xlsx`), buf);
      fs.writeFileSync(path.join(DIR, `${meta.id}.json`), JSON.stringify(meta));
    }
  } catch { /* archive is a bonus */ }
}

export async function listUploads(): Promise<UploadMeta[]> {
  try {
    if (hasKv()) {
      const r = (await kv(["LRANGE", "glowleaf:ups", 0, KEEP - 1])) as unknown as string[] | null;
      return (r ?? []).map((s) => JSON.parse(s) as UploadMeta);
    }
    if (!fs.existsSync(DIR)) return [];
    return fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as UploadMeta).sort((a, b) => b.at.localeCompare(a.at)).slice(0, KEEP);
  } catch { return []; }
}

export async function getUpload(id: string): Promise<Buffer | null> {
  if (!/^U[0-9a-z]+$/.test(id)) return null;
  try {
    if (hasKv()) { const s = await kv(["GET", `glowleaf:up:${id}`]); return s ? Buffer.from(s, "base64") : null; }
    const f = path.join(DIR, `${id}.xlsx`);
    return fs.existsSync(f) ? fs.readFileSync(f) : null;
  } catch { return null; }
}
