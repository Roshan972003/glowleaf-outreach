import { NextResponse } from "next/server";
import { sampleEmails } from "../../../lib/sample";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(sampleEmails().map(({ key, label, when, subject, to, body, html }) => ({ key, label, when, subject, to, body, html })));
}
