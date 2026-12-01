import { NextResponse } from "next/server";
import { api } from "../../../../lib/store";
import { checkSilence } from "../../../../lib/engine";
import { syncInbox } from "../../../../lib/inboxScanner";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
async function handler() {
  try {
    const r = await syncInbox();
    const reminders = await checkSilence();
    return NextResponse.json({ ok: true, ...r, silenceActions: reminders, at: Date.now() });
  } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
}
export const POST = api(handler);
