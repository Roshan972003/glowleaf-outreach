import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { handleSilence } from "../../../lib/engine";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
async function handler(req: Request) {
  const { invite_id, batch_id } = (await req.json().catch(() => ({}))) as { invite_id?: unknown; batch_id?: unknown };
  await handleSilence(typeof invite_id === "string" ? invite_id : undefined, typeof batch_id === "string" ? batch_id : undefined);
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
