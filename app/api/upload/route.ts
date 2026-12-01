import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { brokenWorkbook, demoWorkbook } from "../../../lib/demo";
import { startBatch } from "../../../lib/engine";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(req: Request) {
  const form = await req.formData();
  const f = form.get("file"), kind = form.get("kind");
  const buf = f instanceof File ? Buffer.from(await f.arrayBuffer())
    : kind === "demo" ? demoWorkbook() : kind === "broken" ? brokenWorkbook()
    : fs.readFileSync(path.join(process.cwd(), "public", "Glowleaf_Input_Template.xlsx"));
  const batch = await startBatch(buf);
  return NextResponse.json({ status: batch.status, errors: batch.errors });
}
