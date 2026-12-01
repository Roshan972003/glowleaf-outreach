# Glowleaf Creator Outreach

Autonomous micro-creator outreach and fee negotiation for Glowleaf Skincare. Upload an Excel workbook, the app validates it, emails every creator through your Gmail, reads their replies, and negotiates by deterministic rules (near-zero LLM tokens). Escalations and the final summary go to the manager.

**Pages:** `/` is the landing page (what it does, how it works, the negotiation rules); `/dashboard` is the working app. **Try it in 90 seconds:** click **Watch the guided demo** on the landing page (or **Guided demo** in the dashboard). It loads 8 fake creators and plays every branch (yes, counter, over-ceiling, escalation, unclear, opt-out, silence) with on-screen captions, then sends the manager summary. It is **silent by default**, so you can explain it in your own voice while you screen-record: press **→ / Space** (or *Next*) to take over the pace, drag the demo panel by its grip (or collapse it) so it never covers the email thread, or choose Slow / Normal / Fast. Turn **Voice on** in the demo panel for spoken narration (browser text-to-speech, tab unmuted). **Email Studio** shows all 9 emails as creators see them. **Every upload is its own campaign.** Several can run at the same time (each with its own creators, timers and summary email). A creator's reply is matched by Gmail thread, then by `[INV-xxx]` plus their address, so two uploads that reuse the same invite IDs never mix. The nav bar has a campaign switcher; built-in demo data shows a banner with a *Clear demo data* button.

**Guardrail:** only senders listed in the uploaded `Creators` sheet are ever read or answered. Every other inbox email is left untouched (still unread, no reply, no AI tokens) and logged as `IGNORED` in the Guardrail Audit Log.

## Run locally
```bash
npm install
cp .env.example .env.local   # optional; credentials can also be entered in the UI
npm run dev                  # http://localhost:3000
npm test
```

## Connect Google (3 steps)
1. In [Google Cloud Console](https://console.cloud.google.com/) enable the **Gmail API**, configure the OAuth consent screen (add your Gmail as a test user), and create an **OAuth client ID → Web application**.
2. Add the redirect URI `http://localhost:3000/api/auth/google/callback` (and `https://<your-project>.vercel.app/api/auth/google/callback` for production).
3. Put the Client ID/Secret in `.env.local` or in the app's **Settings**, then click **Connect Gmail**.

## Deploy to Vercel (3 steps)
1. Push this folder to GitHub (see below), then **Import** the repo in Vercel (framework: Next.js).
2. Set env vars: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAILS`, `SESSION_SECRET`, `CRON_SECRET`, optional `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_APP_URL`.
3. Add the production redirect URI above in Google Cloud, deploy, open the URL and click **Connect Gmail**.

Notes:
- `vercel.json` runs `/api/cron/sync` daily (the Hobby plan limit); on Pro change the schedule to `* * * * *` for every-minute checks. The open browser tab also scans every 5s.
- Storage: with the **Upstash Redis** integration (Vercel dashboard → Storage → Create → Upstash for Redis; adds `KV_REST_API_URL` / `KV_REST_API_TOKEN`) the app state, Gmail connection and negotiations persist across deploys. Without it, Vercel falls back to `/tmp`, which resets on every deploy or cold start.
- **Sign-in gate:** set `ALLOWED_EMAILS` (comma-separated Google accounts) and `SESSION_SECRET` and the whole app requires a Google sign-in from those accounts. It reuses the same OAuth client and redirect URI (sign-in asks for email only). Leave them unset for local development.
- **Inbox scanning without a browser tab:** `.github/workflows/sync.yml` calls `/api/cron/sync` every 5 minutes (GitHub may delay runs, and pauses schedules after 60 days without repo activity). Set a repo variable `APP_URL`. (`CRON_SECRET` is optional and only needed if you set one in Vercel.)
- **Google stays in "testing"?** Test-mode logins expire after 7 days. Publish the OAuth app to *In production* (Google Auth Platform → Audience) to stop that; it will show an "unverified app" screen, which is fine for your own account.
- **Light/dark:** the theme button in the header cycles light, dark and system.

## Pushing to a public repo
Only the Glowleaf files belong in the repo. `.gitignore` already excludes `.env*` (except `.env.example`), `data/`, `*.local`, `.vercel`, `node_modules`, `.next`. Check with `git status` before pushing; never commit credentials.

See `CLAUDE.md` for the architecture and negotiation state machine.


## HTTP API (for scripts and automated tests)
All endpoints return JSON. No login.

| Endpoint | What it does |
|---|---|
| `POST /api/upload` | Send the campaign workbook as multipart form data (any field name, e.g. `file`) **or** as the raw request body. `200 {"status":"ACTIVE","batch_id":"B…","invitations":N}` = accepted and outreach started (a new campaign; earlier ones keep running). `422 {"status":"ABORTED","errors":[{sheet,row,field,message}],"report":"..."}` = the workbook was rejected and **nothing was sent**. `400` no file / unreadable body, `413` over 5 MB. `?dry=1` validates only. |
| `GET /api/report` | One campaign at a glance (`?batch=<batch_id>`, default the newest; `campaigns` lists them all): per-invitation `state` (`AWAITING_REPLY`, `CONFIRMED`, `DECLINED`, `NO_RESPONSE`, `ESCALATED`), `agreed_fee`, `complete`, `summary_sent`, the `summary` text (`INV-001 \| CONFIRMED \| 12000`, one line per invitation) and the `escalations` list. |
| `POST /api/reply` | `{"invite_id":"INV-001","text":"...","batch_id":"B…"}` (`batch_id` optional: without it the newest unfinished campaign with that invite ID is used): simulate a creator's reply (the same code path as a real Gmail reply). |
| `POST /api/silence` | `{"invite_id":"INV-001"}` (or no body for everyone waiting): simulate a creator staying silent. |
| `GET /api/state` | The selected campaign (`?batch=<id>`, default newest), its emails, the list of all campaigns, audit log. |
| `POST /api/reset` | Clear everything, or just one campaign with `?batch=<id>` (opt-outs are kept; `?full=1` clears them too). |

In Live Gmail mode, creators are really emailed and their real replies are read from the inbox. A server-side scanner (no browser tab needed) checks every ~5 seconds while a campaign is unfinished, applies the 45 + 45 minute silence timers, and sends the manager's `ESCALATION [INV-xxx]` and `Creator outreach summary` emails.
