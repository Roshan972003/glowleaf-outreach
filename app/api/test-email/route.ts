import { NextResponse } from "next/server";
import { api } from "../../../lib/store";
import { db } from "../../../lib/store";
import { isLive } from "../../../lib/google";
import { send } from "../../../lib/mailer";
import { sampleEmails } from "../../../lib/sample";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Sends one sample email to the connected Gmail account itself, so you can see exactly what creators will get. */
async function handler(req: Request) {
  const { key } = await req.json().catch(() => ({}));
  if (!isLive()) return NextResponse.json({ ok: false, error: "Connect Gmail and switch to Live mode first." }, { status: 400 });
  const s = sampleEmails().find((e) => e.key === (key || "outreach"));
  if (!s) return NextResponse.json({ ok: false, error: "Unknown template" }, { status: 400 });
  const me = db().google.connected_email;
  const e = await send({ to: me, subject: `[TEST] ${s.subject}`, body: s.body, html: s.html, invite_id: null });
  return NextResponse.json({ ok: e.smtp === "sent", to: me, error: e.smtpError });
}
export const POST = api(handler);
