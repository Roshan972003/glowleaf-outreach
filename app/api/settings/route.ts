import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db, save } from "../../../lib/store";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
async function handler(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!Object.keys(b).length) return NextResponse.json({ error: "Send the settings as a JSON object." }, { status: 400 }); // never wipe settings because of a bad body
  const s = db().settings;
  Object.assign(s, { host: String(b.host ?? ""), port: Number(b.port) || 587, secure: !!b.secure, user: String(b.user ?? ""), from: String(b.from ?? "") });
  if (b.pass && b.pass !== "••••••") s.pass = String(b.pass);
  const g = db().google;
  if (typeof b.google_client_id === "string") g.client_id = b.google_client_id.trim();
  if (b.google_client_secret && b.google_client_secret !== "••••••") g.client_secret = String(b.google_client_secret).trim();
  save();
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
