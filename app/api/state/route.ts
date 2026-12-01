import { NextResponse } from "next/server";
import { db } from "../../../lib/store";
import { creds, isConnected, redirectUri } from "../../../lib/google";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const { batch, emails, settings, google, mode, silence, audit, ignoredCount } = db();
  const c = creds();
  return NextResponse.json({
    batch, emails, mode, silence, audit, ignoredCount, llm: !!process.env.ANTHROPIC_API_KEY,
    settings: { ...settings, pass: settings.pass ? "••••••" : "" },
    google: { connected: isConnected(), email: google.connected_email, client_id: c.id, has_secret: !!c.secret, redirect_uri: redirectUri(req) },
  });
}
