import { NextResponse } from "next/server";
import { api } from "../../../../../lib/store";
import { completeAuth, loginEmail, redirectUri } from "../../../../../lib/google";
import { COOKIE, NONCE, allowedEmails, cookieOpts, gateOn, sign, verify } from "../../../../../lib/session";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // a write may wait for the global lock

// One callback serves two flows: "login.<nonce>" (sign in to the app) and the stored random state (connect Gmail).
async function handler(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code"), state = u.searchParams.get("state") || "";
  const cookies = Object.fromEntries((req.headers.get("cookie") || "").split(/;\s*/).map((c) => c.split("=") as [string, string]));
  const go = (q: string) => NextResponse.redirect(new URL(q, req.url));

  if (state.startsWith("login.")) {
    const res = (to: string) => { const r = go(to); r.cookies.set(NONCE, "", cookieOpts(0)); return r; };
    if (!code || !cookies[NONCE] || state !== `login.${cookies[NONCE]}`) return res("/login?error=failed");
    try {
      const email = (await loginEmail(code, redirectUri(req))).toLowerCase();
      if (!allowedEmails().includes(email)) return res("/login?error=denied");
      const r = res("/dashboard");
      r.cookies.set(COOKIE, await sign(email), cookieOpts(7 * 86400));
      return r;
    } catch { return res("/login?error=failed"); }
  }

  if (gateOn() && !(await verify(cookies[COOKIE]))) return go("/login"); // Gmail connect needs a signed-in user
  const to = (q: string) => go(`/dashboard?${q}`);
  if (!code) return to(`auth=error&msg=${encodeURIComponent(u.searchParams.get("error") || "no code returned")}`);
  try { await completeAuth(code, state, redirectUri(req)); return to("auth=ok"); }
  catch (e) { return to(`auth=error&msg=${encodeURIComponent((e as Error).message)}`); }
}
export const GET = api(handler);
