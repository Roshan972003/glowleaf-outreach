import { after, NextResponse } from "next/server";
import { api } from "../../../../lib/store";
import { startBatch } from "../../../../lib/engine";
import { appOrigin } from "../../../../lib/google";
import { kickLoop } from "../../../../lib/scan";
import { MAX_IMPORT, workbookFromEmails, type ImportForm } from "../../../../lib/fromEmails";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Build a campaign from a plain list of emails plus the fields the list lacks. Goes through the same validation as any upload. */
async function handler(req: Request) {
  const f = (await req.json().catch(() => null)) as Partial<ImportForm> | null;
  if (!f || !Array.isArray(f.emails) || f.emails.length === 0) return NextResponse.json({ error: "No email addresses." }, { status: 400 });
  if (f.emails.length > MAX_IMPORT) return NextResponse.json({ error: `Too many addresses (max ${MAX_IMPORT} at once).` }, { status: 400 });
  const form: ImportForm = { emails: f.emails.map(String), campaign: String(f.campaign ?? ""), deliverables: String(f.deliverables ?? ""), post_deadline: String(f.post_deadline ?? ""), standard_fee: Number(f.standard_fee), max_fee: Number(f.max_fee), manager_email: String(f.manager_email ?? "") };
  const batch = await startBatch(workbookFromEmails(form));
  if (batch.status === "ACTIVE") { const origin = appOrigin(req); after(() => kickLoop(origin)); }
  return NextResponse.json({ status: batch.status, batch_id: batch.id, errors: batch.errors }, { status: batch.status === "ABORTED" ? 422 : 200 });
}
export const POST = api(handler);
