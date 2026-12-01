import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { handleSilence } from "../../../lib/engine";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  const { invite_id } = await req.json().catch(() => ({}));
  await handleSilence(invite_id);
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
