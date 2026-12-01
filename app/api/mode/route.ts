import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db, save } from "../../../lib/store";
import { isConnected } from "../../../lib/google";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  const { mode, silence } = await req.json();
  if (mode === "sim" || (mode === "live" && isConnected())) db().mode = mode;
  if (["manual", "2min", "45min"].includes(silence)) db().silence = silence;
  save();
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
