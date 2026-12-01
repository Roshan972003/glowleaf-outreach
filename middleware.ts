import { NextResponse, type NextRequest } from "next/server";

// Optional shared-password gate (HTTP Basic). Without it anyone with a public URL could send mail from the connected Gmail.
export function middleware(req: NextRequest) {
  const pw = process.env.APP_PASSWORD;
  const open = ["/api/cron/sync", "/api/auth/google/callback"]; // cron checks CRON_SECRET; the OAuth callback is only valid with the server-issued one-time `state`
  if (!pw || open.includes(req.nextUrl.pathname)) return NextResponse.next();
  const auth = req.headers.get("authorization") || "";
  if (auth.startsWith("Basic ")) {
    const given = atob(auth.slice(6)).split(":").slice(1).join(":");
    if (given === pw) return NextResponse.next();
  }
  return new NextResponse("Authentication required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Glowleaf"' } });
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
