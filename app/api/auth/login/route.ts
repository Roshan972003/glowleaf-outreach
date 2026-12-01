import { NextResponse } from "next/server";
import { api } from "../../../../lib/store";
import { hasCreds, loginUrl, redirectUri } from "../../../../lib/google";
import { NONCE, cookieOpts, gateOn } from "../../../../lib/session";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock

async function handler(req: Request) {
  if (!gateOn() || !hasCreds() || !process.env.SESSION_SECRET) return NextResponse.redirect(new URL("/login?error=config", req.url));
  const nonce = crypto.randomUUID();
  const res = NextResponse.redirect(loginUrl(redirectUri(req), nonce));
  res.cookies.set(NONCE, nonce, cookieOpts(600));
  return res;
}
export const GET = api(handler);
