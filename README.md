# Glowleaf Creator Outreach

Autonomous micro-creator outreach and fee negotiation for Glowleaf Skincare. Upload an Excel workbook, the app validates it, emails every creator through your Gmail, reads their replies, and negotiates by deterministic rules (near-zero LLM tokens). Escalations and the final summary go to the manager.

**Try it in 60 seconds:** open the app and click **Guided demo**. It loads 8 fake creators and plays every branch (yes, counter, over-ceiling, escalation, unclear, opt-out, silence) with live narration, then sends the manager summary. **Email Studio** shows all 9 emails as creators see them.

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
2. Set env vars: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CRON_SECRET`, optional `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_APP_URL`.
3. Add the production redirect URI above in Google Cloud, deploy, open the URL and click **Connect Gmail**.

Notes:
- `vercel.json` runs `/api/cron/sync` daily (the Hobby plan limit); on Pro change the schedule to `* * * * *` for every-minute checks. The open browser tab also scans every 5s.
- Storage: with the **Upstash Redis** integration (Vercel dashboard → Storage → Create → Upstash for Redis; adds `KV_REST_API_URL` / `KV_REST_API_TOKEN`) the app state, Gmail connection and negotiations persist across deploys. Without it, Vercel falls back to `/tmp`, which resets on every deploy or cold start.
- The app has no login: anyone with the URL can use it, including sending mail from the connected Gmail. Keep the URL private.

## Pushing to a public repo
Only the Glowleaf files belong in the repo. `.gitignore` already excludes `.env*` (except `.env.example`), `data/`, `*.local`, `.vercel`, `node_modules`, `.next`. Check with `git status` before pushing; never commit credentials.

See `CLAUDE.md` for the architecture and negotiation state machine.
