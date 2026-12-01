import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { processCreatorReply } from "../../../lib/engine";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  const { invite_id, text } = (await req.json().catch(() => ({}))) as { invite_id?: unknown; text?: unknown };
  if (typeof invite_id !== "string" || typeof text !== "string" || !text.trim()) return NextResponse.json({ error: "Send JSON like {\"invite_id\":\"INV-001\",\"text\":\"...\"}." }, { status: 400 });
  try { await processCreatorReply(invite_id, text.trim()); return NextResponse.json({ ok: true }); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 404 }); }
}
export const POST = api(handler);
