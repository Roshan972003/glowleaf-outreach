# Glowleaf Creator Outreach — spec

Next.js 15 (App Router, TS, Tailwind) + JSON datastore (`lib/store.ts`: Upstash Redis REST when `KV_REST_API_URL`+`KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) are set; else `data/db.json` locally / `/tmp` on Vercel. Every route is wrapped in `api()`: one request at a time per instance, load state first, one write at the end). `npm run dev`; `npm test`.

## Input workbook (`public/Glowleaf_Input_Template.xlsx`)
- `Creators`: creator_id, name, email, niche, standard_fee, max_fee
- `Invitations`: invite_id, creator_id, campaign, deliverables, post_deadline, manager_email

## Token rules
- Everything except reply classification is deterministic TS (`validator`, `stateMachine`, `templates`). Never use an LLM for math/rules.
- `classifier.ts`: regex fast path = 0 tokens. Haiku (`claude-haiku-4-5-20251001`, max_tokens 60) only when fast path = `unclear` AND `ANTHROPIC_API_KEY` set (or, if that is unset, Gemini via `GEMINI_API_KEY`, model `GEMINI_MODEL` default `gemini-3.5-flash-lite`); input = reply text + current offer only. Exact usage tallied in `batch.tokens`.

## Gatekeeper (`validator.ts`)
Any failure => zero outbound emails, batch ABORTED, row-level error report. Checks: sheets/columns, unknown creator_id, bad creator email, bad manager_email, bad/missing fees or standard>max (plus blank/duplicate invite_id).

## Emails (`mailer.ts`, `templates.ts`, `mime.ts`)
Stored in db always. Live Gmail Mode (Gmail connected + `db.mode === "live"`) sends via Gmail API; else SMTP if configured; else simulated.
Subjects: `[INV-XXX] ...`, except `ESCALATION [INV-XXX]` and `Creator outreach summary`. All creator mails in a thread reuse the *same* subject (Gmail needs matching subjects to thread) and carry `threadId`, `In-Reply-To`, `References` (stored per thread: `threadId`, `refs`).

## Google OAuth (`google.ts`, `/api/auth/google[/callback|/disconnect]`)
Env/UI: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; UI-saved values win over env. Redirect URI is built per request: `NEXT_PUBLIC_APP_URL` else `x-forwarded-proto`+host, + `/api/auth/google/callback`. Scopes: gmail.send, gmail.modify, userinfo.email; `access_type=offline`, `prompt=consent`. Tokens + connected_email persist in `db.google`; the OAuth client's `tokens` event saves refreshes.

## Inbox scanner + Excel-only guardrail (`inboxScanner.ts`, `stateMachine.rosterOf`)
Every ~5s (Web Worker ticker in the page, plus `GET /api/cron/sync` for Vercel Cron, optional `CRON_SECRET`) -> `syncInbox()`. Pages `is:unread in:inbox` ids, skips ids in `db.seen`/`db.ignored`, then per message:
1. Fetch **headers only**. If `From` is not in the Creators-sheet roster -> `IGNORED` audit entry, nothing else: no reply, stays UNREAD, no classifier. Mail older than the batch is ignored too.
2. Roster sender -> claim id in `db.seen` (never reply twice), match only that sender's invitations (`[INV-XXX]`, then threadId, then awaiting), strip quotes (`quote.ts`), mark that email READ, `processCreatorReply()` (regex classifier, Haiku only if unclear) -> state machine -> Gmail reply. Terminal/opt-out threads log `LOCKED` and never reply.
Audit log: `db.audit` (UI tab "Guardrail Audit"); `db.ignoredCount` feeds the KPI card.

## Silence timer (`engine.checkSilence`)
`db.silence`: manual | 2min | 45min since `thread.lastOutAt`; runs inside the sync endpoint. 1st expiry = reminder, 2nd = NO_RESPONSE.

## State machine (`stateMachine.ts`)
States: AWAITING_REPLY -> CONFIRMED | DECLINED | NO_RESPONSE | ESCALATED (terminal = locked, never contacted again).
- offer = standard_fee. Explicit yes => agreed = current_offer.
- counter <= max_fee => accept at their fee. counter > max_fee: first => counter once at max_fee (hard ceiling); again => DECLINED.
- out-of-brief (exclusivity, ad/usage rights, whitelisting, extra deliverables) => ESCALATED + email manager, no reply to creator.
- unclear: ask once (clarification_used), then DECLINED.
- silence: one reminder (reminder_used), then NO_RESPONSE.
- opt-out => DECLINED + do_not_contact (persisted in `db.doNotContact`, honoured by later batches); no email sent.
- When all invitations are terminal: one `Creator outreach summary` to manager, lines `INV-001 | CONFIRMED | 12000`, `INV-002 | DECLINED | -`, `INV-003 | NO_RESPONSE | -` (fee only when CONFIRMED, `-` otherwise; exactly as the brief shows).

## Emails (`emailKit.ts`, `templates.ts`, `mime.ts`)
One content model (`Block[]`) renders to a branded, table-based HTML part and a plain-text part; Gmail/SMTP send `multipart/alternative`. The batch summary stays plain text, strictly one line per invitation. `sample.ts` renders every template for Email Studio (`GET /api/preview`) and `POST /api/test-email` (sends a sample to the connected Gmail only).

## Explainability + demo
`Thread.why` holds the plain-English reason for the latest decision (set only in `stateMachine.ts`). `demoScript.ts` is the 12-step guided demo (8 creators from `demo.ts`) that fires every rule; `tests/engine.test.ts` asserts its final states. `POST /api/upload?dry=1` validates without storing or sending (feeds the pre-flight modal).

## Sign-in gate + theme
`middleware.ts` + `lib/session.ts`: with `ALLOWED_EMAILS` set, every page/API needs a signed `gl_session` cookie (HMAC with `SESSION_SECRET`, 7 days, email must be on the allowlist). Login = Google OAuth with `openid email` only, through the same `/api/auth/google/callback` (state `login.<nonce>` + nonce cookie; other states are the Gmail connect flow, which also requires a session). Open routes: `/login`, `/api/auth/login|logout`, the callback, `/api/cron/sync` (needs `Bearer CRON_SECRET` whenever the gate is on). Theme: CSS variables (`--ink`, `--surface`, `--canvas`, `--brand`, `--brandbg`) + Tailwind `dark:`; `useTheme()` in `app/ui.tsx` (light/dark/system, `localStorage` key `gl-theme`).
`.github/workflows/sync.yml` pings the cron route every 5 min. One summary email goes to each distinct `manager_email` (`templates.summaries`). Uploads: 5 MB and 2000 rows per sheet max.

`app/narrate.ts` + `useDemo` (`app/demo.tsx`): one demo, voice optional. Default is silent (key `gl-demo-voice`, off); Voice on speaks an intro and each step via the browser's `speechSynthesis` and waits for it (a silent engine can't stall the demo: safety timeout). Voice off = captions only, paced Slow/Normal/Fast; → / Space (or Next) claims the step and pauses auto-play so a presenter controls the pace.

Routes: `/` landing (`app/page.tsx`, server component + `landing-nav.tsx`), `/dashboard` the app (`app/dashboard/page.tsx`; `?demo=1` auto-starts the guided demo), `/privacy`, `/terms`, `/login` (only when the sign-in gate is enabled). OAuth callbacks return to `/dashboard`.

## Background scanner (`lib/scan.ts`)
Serverless has no long-running process, so `scanLoop` scans every 5 s for ~48 s inside `after()`, then calls `/api/cron/sync?loop=1` to hand over to a fresh invocation, until the campaign is finished (or 6 h). It is started by an upload, by `/api/cron/sync` (GitHub Actions / Vercel cron) and by a heartbeat in `/api/state`. Redis locks (`lock("loop")` lease = one chain; `lock("scan")` = one scan at a time) guarantee a creator is never answered twice. `exclusive()` serializes all state access per instance. Demo campaigns (`batch.demo`) are never sent live and never scanned, and never change the global mode.

## Multiple campaigns
`db.batches` (not a single `batch`; older saved data is migrated in `store.merge`). Each upload is a `Batch`; every `Thread` and `Email` carries `batch_id`. `lib/campaigns.ts` has the helpers (`findThread(inviteId, batchId?)`: exact with a batch id, otherwise the newest unfinished campaign). The scanner's roster is the union of all running campaigns' creators and `matchThread` ranks by Gmail thread, then `[INV-xxx]` tag, then newest unfinished campaign. Timers and summaries run per campaign; demo campaigns are skipped by timers and the scanner. State/report/reset accept `?batch=`.
