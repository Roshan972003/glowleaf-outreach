import { NextResponse } from "next/server";
import { scanOnce } from "../../../../lib/scan";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
/** One scan now (used by the page's 5 s ticker and the "Scan now" button). Not wrapped in api(): scanOnce takes the locks itself. */
export async function POST() {
  try { return NextResponse.json({ ...(await scanOnce()), at: Date.now() }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
}
