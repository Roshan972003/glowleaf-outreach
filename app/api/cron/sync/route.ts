import { NextResponse } from "next/server";
import { checkSilence } from "../../../../lib/engine";
import { syncInbox } from "../../../../lib/inboxScanner";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try { return NextResponse.json({ ok: true, ...(await syncInbox()), silenceActions: await checkSilence() }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
}
