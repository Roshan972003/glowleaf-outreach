import { after, NextResponse } from "next/server";
import { appOrigin } from "../../../../lib/google";
import { kickLoop, scanLoop, scanOnce } from "../../../../lib/scan";
import { gateOn } from "../../../../lib/session";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called by cron/GitHub (one scan) and by itself with ?loop=1 (the background scanner chain, see lib/scan.ts).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if ((secret || gateOn()) && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const origin = appOrigin(req);
  try {
    if (new URL(req.url).searchParams.get("loop") === "1") { after(() => scanLoop(origin)); return NextResponse.json({ ok: true, loop: true }); }
    const r = await scanOnce();
    if (r.more) after(() => kickLoop(origin)); // make sure the background scanner is running
    return NextResponse.json(r);
  } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
}
