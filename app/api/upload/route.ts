import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import fs from "node:fs";
import path from "node:path";
import { brokenWorkbook, demoWorkbook } from "../../../lib/demo";
import { startBatch } from "../../../lib/engine";
import { parseWorkbook } from "../../../lib/validator";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
async function handler(req: Request) {
  const form = await req.formData();
  const f = form.get("file"), kind = form.get("kind");
  if (f instanceof File && f.size > 5_000_000) return NextResponse.json({ error: "File too large (max 5 MB)." }, { status: 413 });
  const buf = f instanceof File ? Buffer.from(await f.arrayBuffer())
    : kind === "demo" ? demoWorkbook() : kind === "broken" ? brokenWorkbook()
    : fs.readFileSync(path.join(process.cwd(), "public", "Glowleaf_Input_Template.xlsx"));
  if (new URL(req.url).searchParams.get("dry")) { // validate only: nothing is stored or sent
    const p = parseWorkbook(buf);
    const rows = p.invites.map((i) => { const c = p.creators.find((x) => x.creator_id === i.creator_id); return { invite_id: i.invite_id, name: c?.name ?? "", email: c?.email ?? "", niche: c?.niche ?? "", standard_fee: c?.standard_fee ?? 0, max_fee: c?.max_fee ?? 0, campaign: i.campaign, deliverables: i.deliverables, post_deadline: i.post_deadline, manager_email: i.manager_email }; });
    return NextResponse.json({ ok: p.ok, errors: p.errors, rows });
  }
  const batch = await startBatch(buf, kind === "demo" || kind === "broken");
  return NextResponse.json({ status: batch.status, errors: batch.errors });
}
export const POST = api(handler);
