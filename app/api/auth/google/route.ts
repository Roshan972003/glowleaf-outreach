import { NextResponse } from "next/server";
import { api } from "../../../../lib/store";
import { authUrl, hasCreds, redirectUri } from "../../../../lib/google";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
async function handler(req: Request) {
  if (!hasCreds()) return NextResponse.redirect(new URL("/?auth=missing", req.url));
  return NextResponse.redirect(authUrl(redirectUri(req)));
}
export const GET = api(handler);
