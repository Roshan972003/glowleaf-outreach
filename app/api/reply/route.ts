import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { processCreatorReply } from "../../../lib/engine";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
async function handler(req: Request) {
  const { invite_id, text, batch_id } = (await req.json().catch(() => ({}))) as { invite_id?: unknown; text?: unknown; batch_id?: unknown };
  if (typeof invite_id !== "string" || typeof text !== "string" || !text.trim()) return NextResponse.json({ error: "Send JSON like {\"invite_id\":\"INV-001\",\"text\":\"...\"} (optional \"batch_id\" when several campaigns reuse an invite ID)." }, { status: 400 });
  try { await processCreatorReply(invite_id, text.trim(), {}, typeof batch_id === "string" ? batch_id : undefined); return NextResponse.json({ ok: true }); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 404 }); }
}
export const POST = api(handler);
