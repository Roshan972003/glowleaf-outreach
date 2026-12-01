import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, gateOn, verify } from "./lib/session";

// With ALLOWED_EMAILS set, every page and API needs a valid Google sign-in session.
// Open on purpose: the login pages, the OAuth callback (it checks the session / nonce itself) and the cron route (Bearer secret).
const OPEN = ["/login", "/privacy", "/terms", "/api/auth/login", "/api/auth/logout", "/api/auth/google/callback", "/api/cron/sync"];

export async function middleware(req: NextRequest) {
  if (!gateOn()) return NextResponse.next();
  const p = req.nextUrl.pathname;
  if (OPEN.some((o) => p === o || p.startsWith(`${o}/`))) return NextResponse.next();
  if (await verify(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (p.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
