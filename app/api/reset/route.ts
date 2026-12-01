import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db, save } from "../../../lib/store";
export const dynamic = "force-dynamic";
/** Clears the campaign. Opt-outs are kept (the brief: never email them again) unless ?full=1 asks to wipe those too. */
async function handler(req: Request) {
  const d = db();
  d.batch = null; d.emails = []; d.seen = []; d.ignored = []; d.audit = []; d.ignoredCount = 0;
  if (new URL(req.url).searchParams.get("full") === "1") d.doNotContact = [];
  save();
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
