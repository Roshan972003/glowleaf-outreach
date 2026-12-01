import { NextResponse } from "next/server";
import { authUrl, hasCreds, redirectUri } from "../../../../lib/google";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!hasCreds()) return NextResponse.redirect(new URL("/?auth=missing", req.url));
  return NextResponse.redirect(authUrl(redirectUri(req)));
}
