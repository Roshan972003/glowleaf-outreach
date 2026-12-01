// Signed-cookie sessions for the optional Google sign-in gate. Web Crypto only, so it also runs in the Edge middleware.
const enc = new TextEncoder();
export const COOKIE = "gl_session";
export const NONCE = "gl_nonce";

export const allowedEmails = () => (process.env.ALLOWED_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
/** The gate is on whenever ALLOWED_EMAILS is set (leave it unset for local development). */
export const gateOn = () => allowedEmails().length > 0;
const secret = () => process.env.SESSION_SECRET || "";

const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));
async function hmac(data: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };

export async function sign(email: string, ttlMs = 7 * 864e5): Promise<string> {
  const p = `${b64u(enc.encode(email.toLowerCase()))}.${Date.now() + ttlMs}`;
  return `${p}.${await hmac(p)}`;
}
/** The signed-in email if the cookie is genuine, unexpired and still on the allowlist. */
export async function verify(token?: string): Promise<string | null> {
  if (!token || !secret()) return null;
  const [e, exp, sig] = token.split(".");
  if (!e || !exp || !sig || Number(exp) < Date.now() || !same(await hmac(`${e}.${exp}`), sig)) return null;
  try { const email = unb64u(e).toLowerCase(); return allowedEmails().includes(email) ? email : null; } catch { return null; }
}
export const cookieOpts = (maxAge: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge });
