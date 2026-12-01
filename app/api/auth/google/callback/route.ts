import { NextResponse } from "next/server";
import { api } from "../../../../../lib/store";
import { completeAuth, redirectUri } from "../../../../../lib/google";
export const dynamic = "force-dynamic";
async function handler(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const to = (q: string) => NextResponse.redirect(new URL(`/?${q}`, req.url));
  if (!code) return to(`auth=error&msg=${encodeURIComponent(u.searchParams.get("error") || "no code returned")}`);
  try { await completeAuth(code, u.searchParams.get("state") || "", redirectUri(req)); return to("auth=ok"); }
  catch (e) { return to(`auth=error&msg=${encodeURIComponent((e as Error).message)}`); }
}
export const GET = api(handler);
