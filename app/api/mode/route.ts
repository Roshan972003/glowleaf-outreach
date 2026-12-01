import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db, save } from "../../../lib/store";
import { isConnected } from "../../../lib/google";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
async function handler(req: Request) {
  const { mode, silence } = (await req.json().catch(() => ({}))) as { mode?: string; silence?: string };
  if (mode === undefined && silence === undefined) return NextResponse.json({ error: "Send JSON like {\"mode\":\"live\"} or {\"silence\":\"45min\"}." }, { status: 400 });
  if (mode === "sim" || (mode === "live" && isConnected())) db().mode = mode;
  if (silence === "manual" || silence === "2min" || silence === "45min") db().silence = silence;
  save();
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
