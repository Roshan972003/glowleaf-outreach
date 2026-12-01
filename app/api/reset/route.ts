import { NextResponse } from "next/server";
import { db, save } from "../../../lib/store";
export const dynamic = "force-dynamic";
export async function POST() {
  const d = db();
  d.batch = null; d.emails = []; d.seen = []; d.ignored = []; d.audit = []; d.ignoredCount = 0; save();
  return NextResponse.json({ ok: true });
}
