import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db, save } from "../../../lib/store";
export const dynamic = "force-dynamic";
async function handler() {
  const d = db();
  d.batch = null; d.emails = []; d.seen = []; d.ignored = []; d.audit = []; d.ignoredCount = 0; save();
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
