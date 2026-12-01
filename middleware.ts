import { NextResponse, type NextRequest } from "next/server";

// Optional shared-password gate (HTTP Basic). Without it anyone with a public URL could send mail from the connected Gmail.
export function middleware(req: NextRequest) {
  const pw = process.env.APP_PASSWORD;
  if (!pw || req.nextUrl.pathname === "/api/cron/sync") return NextResponse.next(); // cron route checks CRON_SECRET itself
  const auth = req.headers.get("authorization") || "";
  if (auth.startsWith("Basic ")) {
    const given = atob(auth.slice(6)).split(":").slice(1).join(":");
    if (given === pw) return NextResponse.next();
  }
  return new NextResponse("Authentication required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Glowleaf"' } });
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
