import { NextResponse } from "next/server";
import { listUploads } from "../../../lib/uploads";
export const dynamic = "force-dynamic";

/** Every workbook ever uploaded, newest first, with a download link. Survives deleting the campaign. */
export async function GET() {
  const ups = await listUploads();
  return NextResponse.json({ uploads: ups.map((u) => ({ ...u, download: `/api/uploads/${u.id}` })) });
}
