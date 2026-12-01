import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db } from "../../../lib/store";
import { COOKIE, gateOn, verify } from "../../../lib/session";
import { creds, isConnected, redirectUri } from "../../../lib/google";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  const { batch, emails, settings, google, mode, silence, audit, ignoredCount } = db();
  const c = creds();
  const cookie = (req.headers.get("cookie") || "").split(/;\s*/).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return NextResponse.json({
    gate: gateOn(), user: gateOn() ? await verify(cookie) : null,
    batch, emails, mode, silence, audit, ignoredCount, llm: !!process.env.ANTHROPIC_API_KEY,
    settings: { ...settings, pass: settings.pass ? "••••••" : "" },
    google: { connected: isConnected(), email: google.connected_email, client_id: c.id, has_secret: !!c.secret, redirect_uri: redirectUri(req) },
  });
}
export const GET = api(handler);
