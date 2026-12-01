import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db, save } from "../../../lib/store";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
/**
 * ?batch=<id> removes just that campaign. Without it everything is cleared. Opt-outs are kept (the brief: never email them
 * again) unless ?full=1 asks to wipe those too.
 */
async function handler(req: Request) {
  const d = db(), q = new URL(req.url).searchParams, id = q.get("batch");
  if (id) { d.batches = d.batches.filter((b) => b.id !== id); d.emails = d.emails.filter((e) => e.batch_id !== id); }
  else { d.batches = []; d.emails = []; d.seen = []; d.ignored = []; d.audit = []; d.ignoredCount = 0; }
  if (q.get("full") === "1") d.doNotContact = [];
  save();
  return NextResponse.json({ ok: true });
}
export const POST = api(handler);
