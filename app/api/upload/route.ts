import { after, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { api } from "../../../lib/store";
import { brokenWorkbook, demoWorkbook } from "../../../lib/demo";
import { startBatch } from "../../../lib/engine";
import { extractEmailList } from "../../../lib/fromEmails";
import { appOrigin } from "../../../lib/google";
import { kickLoop } from "../../../lib/scan";
import { saveUpload } from "../../../lib/uploads";
import { parseWorkbook } from "../../../lib/validator";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 5_000_000;
const bad = (error: string, status = 400) => NextResponse.json({ status: "REJECTED", error, errors: [{ sheet: "-", row: null, field: "-", message: error }] }, { status });

/** The workbook can arrive as multipart form data (any field name) or as the raw request body. `kind` only picks built-in files. */
async function readUpload(req: Request): Promise<{ buf?: Buffer; kind?: string; name?: string; tooBig?: boolean; error?: string }> {
  const ct = req.headers.get("content-type") || "";
  try {
    if (ct.includes("multipart/form-data") || ct.includes("application/x-www-form-urlencoded")) {
      const form = await req.formData();
      const kind = String(form.get("kind") ?? "") || undefined;
      for (const [, v] of form.entries()) if (typeof v !== "string") return v.size > MAX_BYTES ? { tooBig: true } : { buf: Buffer.from(await v.arrayBuffer()), kind, name: v.name };
      return { kind };
    }
    const ab = await req.arrayBuffer();
    if (ab.byteLength > MAX_BYTES) return { tooBig: true };
    return ab.byteLength ? { buf: Buffer.from(ab) } : {};
  } catch { return { error: "Could not read the request body. Send the Excel file as multipart form data (field \"file\") or as the raw request body." }; }
}

async function handler(req: Request) {
  const u = await readUpload(req);
  if (u.error) return bad(u.error);
  if (u.tooBig) return bad("File too large (max 5 MB).", 413);
  let buf = u.buf;
  const builtin = !buf;
  if (!buf) {
    if (u.kind === "demo") buf = demoWorkbook();
    else if (u.kind === "broken") buf = brokenWorkbook();
    else if (u.kind === "sample") buf = fs.readFileSync(path.join(process.cwd(), "public", "Glowleaf_Input_Template.xlsx"));
    else return bad("No file uploaded. Send the Excel workbook as multipart form data (field \"file\") or as the raw request body.");
  }
  if (new URL(req.url).searchParams.get("dry")) { // validate only: nothing is stored or sent
    const p = parseWorkbook(buf);
    const rows = p.invites.map((i) => { const c = p.creators.find((x) => x.creator_id === i.creator_id); return { invite_id: i.invite_id, name: c?.name ?? "", email: c?.email ?? "", niche: c?.niche ?? "", standard_fee: c?.standard_fee ?? 0, max_fee: c?.max_fee ?? 0, campaign: i.campaign, deliverables: i.deliverables, post_deadline: i.post_deadline, manager_email: i.manager_email }; });
    // No template sheets but the file has email addresses: let the UI offer to build a campaign from them.
    const missingSheet = p.errors.some((e) => e.message.startsWith("Missing required sheet"));
    return NextResponse.json({ ok: p.ok, errors: p.errors, rows, emailList: !p.ok && missingSheet ? extractEmailList(buf) : [] });
  }
  const batch = await startBatch(buf, builtin && (u.kind === "demo" || u.kind === "broken"));
  if (!builtin) after(() => saveUpload(buf!, { name: u.name || "workbook.xlsx", batch_id: batch.id, status: batch.status })); // keep the original file, even if the campaign is deleted later
  if (batch.status === "ACTIVE" && !batch.demo) { const origin = appOrigin(req); after(() => kickLoop(origin)); }
  return NextResponse.json(
    { status: batch.status, batch_id: batch.id, invitations: batch.threads.length, errors: batch.errors, report: batch.report || undefined },
    { status: batch.status === "ABORTED" ? 422 : 200 }, // 422 = the workbook was rejected, nothing was sent
  );
}
export const POST = api(handler);
