import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db } from "../../../lib/store";
import { creds, isConnected, redirectUri } from "../../../lib/google";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  const { batch, emails, settings, google, mode, silence, audit, ignoredCount } = db();
  const c = creds();
  return NextResponse.json({
    batch, emails, mode, silence, audit, ignoredCount, llm: !!process.env.ANTHROPIC_API_KEY,
    settings: { ...settings, pass: settings.pass ? "••••••" : "" },
    google: { connected: isConnected(), email: google.connected_email, client_id: c.id, has_secret: !!c.secret, redirect_uri: redirectUri(req) },
  });
}
export const GET = api(handler);
