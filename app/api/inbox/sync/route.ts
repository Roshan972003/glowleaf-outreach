import { NextResponse } from "next/server";
import { checkSilence } from "../../../../lib/engine";
import { syncInbox } from "../../../../lib/inboxScanner";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function POST() {
  try {
    const r = await syncInbox();
    const reminders = await checkSilence();
    return NextResponse.json({ ok: true, ...r, silenceActions: reminders, at: Date.now() });
  } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
}
