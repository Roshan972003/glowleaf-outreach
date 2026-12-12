import { after, NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db } from "../../../lib/store";
import { findBatch, latestBatch, summarize } from "../../../lib/campaigns";
import { llmProvider } from "../../../lib/classifier";
import { hasWork, kickLoop, loopRunning } from "../../../lib/scan";
import { COOKIE, gateOn, verify } from "../../../lib/session";
import { appOrigin, creds, isConnected, redirectUri } from "../../../lib/google";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock
async function handler(req: Request) {
  const { emails: allEmails, settings, google, mode, silence, audit, ignoredCount, batches } = db();
  const asked = new URL(req.url).searchParams.get("batch");
  const batch = findBatch(asked) ?? latestBatch() ?? null; // ?batch=<id> picks a campaign, default the newest
  const emails = batch ? allEmails.filter((e) => e.batch_id === batch.id) : [];
  const c = creds();
  if (hasWork()) { const origin = appOrigin(req); after(async () => { if (!(await loopRunning())) await kickLoop(origin); }); } // heartbeat: restart the background scanner if it stopped
  const cookie = (req.headers.get("cookie") || "").split(/;\s*/).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return NextResponse.json({
    gate: gateOn(), user: gateOn() ? await verify(cookie) : null,
    lastScanAt: db().lastScanAt ?? null,
    batch, batches: batches.map(summarize), emails, mode, silence, audit, ignoredCount, llm: !!llmProvider(),
    settings: { ...settings, pass: settings.pass ? "••••••" : "" },
    google: { connected: isConnected(), email: google.connected_email, expired: !!google.expired, client_id: c.id, has_secret: !!c.secret, redirect_uri: redirectUri(req) },
  });
}
export const GET = api(handler, { readOnly: true });
