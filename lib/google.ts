import crypto from "node:crypto";
import { google } from "googleapis";
import { db, save } from "./store";

export const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.modify", "https://www.googleapis.com/auth/userinfo.email"];
/** NEXT_PUBLIC_APP_URL, else the request's forwarded proto + host, so one build works on localhost and Vercel. */
export function appOrigin(req: Request): string {
  const env = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  if (env) return env;
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || new URL(req.url).host;
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() || new URL(req.url).protocol.replace(":", "");
  return `${proto}://${host}`;
}
export const redirectUri = (req: Request) => `${appOrigin(req)}/api/auth/google/callback`;

/** UI-saved credentials win; .env.local is the fallback. */
export function creds() {
  const g = db().google;
  return { id: g.client_id || process.env.GOOGLE_CLIENT_ID || "", secret: g.client_secret || process.env.GOOGLE_CLIENT_SECRET || "" };
}
export const hasCreds = () => { const c = creds(); return !!(c.id && c.secret); };
export const isConnected = () => !!(db().google.refresh_token && db().google.connected_email);
export const isLive = () => isConnected() && db().mode === "live";

export function oauthClient(redirect?: string) {
  const { id, secret } = creds();
  if (!id || !secret) throw new Error("Google Client ID / Secret not configured");
  const c = new google.auth.OAuth2(id, secret, redirect);
  const g = db().google;
  if (g.refresh_token) c.setCredentials({ access_token: g.access_token || undefined, refresh_token: g.refresh_token, expiry_date: g.expiry_date || undefined });
  // googleapis refreshes expired access tokens itself; persist whatever it hands back.
  c.on("tokens", (t) => {
    const cur = db().google;
    if (t.access_token) cur.access_token = t.access_token;
    if (t.refresh_token) cur.refresh_token = t.refresh_token;
    if (t.expiry_date) cur.expiry_date = t.expiry_date;
    save();
  });
  return c;
}

export const gmail = () => google.gmail({ version: "v1", auth: oauthClient() });

export function authUrl(redirect: string): string {
  const state = crypto.randomBytes(16).toString("hex");
  db().google.state = state;
  save();
  return oauthClient(redirect).generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES, state });
}

/** Sign-in-only consent (openid + email, no Gmail access). State carries a nonce that is also set as a cookie. */
export function loginUrl(redirect: string, nonce: string): string {
  return oauthClient(redirect).generateAuthUrl({ scope: ["openid", "https://www.googleapis.com/auth/userinfo.email"], prompt: "select_account", state: `login.${nonce}` });
}
export async function loginEmail(code: string, redirect: string): Promise<string> {
  const c = oauthClient(redirect);
  const { tokens } = await c.getToken(code);
  const t = await c.verifyIdToken({ idToken: tokens.id_token!, audience: creds().id });
  const p = t.getPayload();
  if (!p?.email || !p.email_verified) throw new Error("unverified email");
  return p.email;
}

export async function completeAuth(code: string, state: string, redirect: string) {
  const g = db().google;
  if (!g.state || state !== g.state) throw new Error("Invalid OAuth state");
  g.state = "";
  const c = oauthClient(redirect);
  const { tokens } = await c.getToken(code);
  c.setCredentials(tokens);
  const info = await google.oauth2({ version: "v2", auth: c }).userinfo.get();
  if (!tokens.refresh_token && !g.refresh_token) throw new Error("Google returned no refresh token; remove the app at myaccount.google.com/permissions and retry");
  Object.assign(g, { access_token: tokens.access_token || "", refresh_token: tokens.refresh_token || g.refresh_token, expiry_date: tokens.expiry_date || 0, connected_email: info.data.email || "" });
  g.expired = false;
  db().mode = "live";
  save();
}

/** Google rejected the stored login (refresh token expired or revoked): flag it so the UI says "Reconnect". */
export function noteAuthError(msg: string) { if (/invalid_grant/i.test(msg)) { db().google.expired = true; save(); } }

export async function disconnect() {
  const g = db().google;
  try { if (g.refresh_token) await oauthClient().revokeToken(g.refresh_token); } catch { /* best effort */ }
  Object.assign(g, { access_token: "", refresh_token: "", expiry_date: 0, connected_email: "", state: "" });
  db().mode = "sim";
  save();
}
