import { NextResponse } from "next/server";
import { handleSilence } from "../../../lib/engine";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { invite_id } = await req.json().catch(() => ({}));
  await handleSilence(invite_id);
  return NextResponse.json({ ok: true });
}
