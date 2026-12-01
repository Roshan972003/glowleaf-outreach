import { NextResponse } from "next/server";
import { COOKIE, cookieOpts } from "../../../../lib/session";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/login", req.url));
  res.cookies.set(COOKIE, "", cookieOpts(0));
  return res;
}
