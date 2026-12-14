# TradeSabi

Voice-note sales bookkeeping for Nigerian market traders.

A trader taps record and says — *"I sell three bag rice, forty-five thousand each, Chidi carry two thousand"* — and TradeSabi writes the books: it transcribes the note as they speak, fills in the entry, and the trader confirms it. Sales, daily total, who owes what. No forms, no typing.

## The problem

Millions of small traders in Nigeria keep their books in their head or a notebook. They cannot tell you today's sales, profit, or how much customers owe them. Existing bookkeeping apps assume comfort with forms and accounting terms, and ask for typing a trader may not want to do with a customer waiting.

## What it does

- Speak the sale in English or Pidgin; the app transcribes it live and fills in the entry
- Review and confirm before anything touches the books — uncertain entries never save themselves
- Daily total, all-time total, and a list of debtors on request
- Every entry gets a reference code the trader can quote to a customer
- Inventory and profit are derived from the ledger — no separate module to maintain

## Screens

| Route | What it does |
| --- | --- |
| `/` | Overview: sales, cash received, outstanding debt, expenses, gross profit, 30-day chart, low stock, recent activity |
| `/ledger` | Transaction ledger — search, filter by type/status/date/customer, sort, paginate, view/edit/delete, CSV export, record a sale with a line editor |
| `/voice` | Voice inbox — record a note, live browser transcription, parsed draft, confirm before it reaches the ledger, inbox history |
| `/products` | Inventory — stock, cost and selling price, margin, low-stock alerts, stock adjustments with movement history |
| `/customers` | Customer directory and profiles — purchases, payments, outstanding balance, per-customer payment recording |
| `/debts` | Open, overdue and settled debts, partial payments against a sale, payment history |
| `/expenses` | Expense CRUD, categories, 6-month chart, category breakdown, CSV |
| `/suppliers` | Supplier directory, contacts, spend and purchase history |
| `/reports` | Date-range reports: KPIs, sales vs expenses, best sellers, customer performance, expense split, inventory summary, CSV and print |
| `/assistant` | Business assistant chat — answers computed from your own figures |
| `/notifications` | Activity centre with unread counts |
| `/settings` | Business profile, preferences, account, integrations, data export/reset |
| `/welcome`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/setup` | Onboarding and demo authentication |

Light, dark and system themes work across every screen. Keyboard: `Ctrl/Cmd+K` opens global search.

## Live demo

**https://zura-hack.github.io/TradeSabi/** — the frontend, deployed from `main` to GitHub Pages by `.github/workflows/deploy.yml`.

Pages cannot run a Node server, so that build is a static export (`GITHUB_PAGES=true` sets `output: "export"` and the `/TradeSabi` base path). All data is in your browser's `localStorage`; Settings → Data → Reset demo data restores the seed.

Voice entry works on the live site in **Chrome or Edge** (desktop or Android): open `/voice`, tap the mic, allow the microphone, and speak. The browser transcribes as you talk — the audio is never uploaded — and the parsed entry opens for confirmation. Firefox and Safari do not support in-browser speech recognition, so the page offers "Type it instead".

## Run locally

**Web frontend** — needs Node 18.18+.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm test           # extractor + ledger tests (message server, optional)
```

First load seeds a demo business (Awal Stores): 12 products, 8 customers, 56 days of sales, open debts, three voice notes awaiting confirmation and a handful of notifications. Everything you do is saved in `localStorage`; **Settings → Data → Reset demo data** puts it back.

**Optional: WhatsApp message server.** TradeSabi no longer depends on WhatsApp — the app's own voice inbox is the primary path. This small Node service is kept for a future channel: it accepts typed sales and voice notes over WhatsApp, with a SQLite ledger.

```bash
cp .env.example .env   # set VERIFY_TOKEN; add WHATSAPP_TOKEN/PHONE_NUMBER_ID to send real messages
npm run server:dev     # http://localhost:3001/webhook
npm test               # 12 tests: extractor + ledger, confirm flow, idempotency
```

What it does:

- Typed sale → parsed and saved immediately, replied with the entry, the debt and today's total
- Voice note → downloaded from WhatsApp, transcribed, parsed, then held as a **draft**; the trader replies `YES` to save or `NO` to cancel — nothing uncertain touches the books
- `who owes me`, `how much did I sell today` → answered from the ledger
- Duplicate WhatsApp deliveries are ignored by message id, so a retry never double-counts a sale

Without `LLM_API_KEY` the extractor falls back to a rule-based parser, so text sales work offline. Voice notes need `STT_API_KEY` (OpenAI Whisper by default; any OpenAI-compatible `/audio/transcriptions` endpoint works via `STT_BASE_URL`).

## Optional: deploying the WhatsApp server

GitHub Pages hosts the frontend only — a static export cannot receive webhooks. The message server is a small Docker image:

```bash
docker build -t tradesabi-webhook .
docker run -p 8080:8080 -e VERIFY_TOKEN=devtoken -e DB_PATH=/data/tradesabi.db -v tradesabi:/data tradesabi-webhook
```

On Render, `render.yaml` describes the service (Docker, `/health` check, 1 GB disk at `/data`). The disk is what keeps the ledger across deploys; Render's free plan does not include disks, so use a paid instance or accept that the ledger resets.

Environment variables to set on the host: `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, `VERIFY_TOKEN`, and `STT_API_KEY` for voice. Then in the Meta app dashboard → WhatsApp → Configuration, set:

- Callback URL: `https://<your-host>/webhook`
- Verify token: the same `VERIFY_TOKEN`
- Subscribe to the `messages` field

The Meta test number can message up to five verified recipients without business verification, which is enough for a demo. For the video: text a sale, record a voice note, reply `YES`, then ask `who owes me`.

## Optional: Supabase backend (real accounts and sync)

Out of the box the app stores everything in `localStorage`, which is what the hosted demo does. Set two public environment variables and it becomes a real multi-device app: accounts, sign-in, and one workspace row per user in Postgres, protected by row-level security.

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste `supabase/schema.sql`, run it. That creates the `workspaces` table, its "own workspace" policy and the table grants.
3. In **Authentication → Sign In / Providers → Email**, turn **Confirm email** off for the demo. Otherwise every sign-up also sends a mail, and Supabase's built-in mailer rate-limits quickly (judges would see "email rate limit exceeded").
3. Copy **Project URL** and the **anon public** key from **Project Settings → API**.
4. Locally, put them in `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   ```

5. For the live site, add the same two names under **Settings → Secrets and variables → Actions → Variables** and push. The Pages workflow passes them into the build.

How it behaves:

- Sign up or sign in on `/signup` or `/login`; the account is real, the password never touches our code.
- The workspace (transactions, products, customers, settings, everything) is saved as one document per user and reloaded on any device after sign-in.
- Saves are debounced, so a burst of edits writes once.
- With the variables unset, the app silently falls back to the localStorage demo and keeps working. Nothing breaks if you skip this section.
- If email confirmation is enabled in Supabase (default), sign-up returns you to `/login` with a "confirm your email" message.

The anon key is designed to be public in the browser; the policy is what stops another user from reading your row. Never put the `service_role` key in `NEXT_PUBLIC_*`.

## Architecture

```
lib/types.ts      data model — money is integer naira everywhere
lib/format.ts     naira/date formatting, CSV download, ids, growth
lib/seed.ts       deterministic demo data
lib/services.ts   TradeSabiRepo: load/save/reset behind one interface (localStorage or Supabase) + Db migrations
lib/store.tsx     React context + actions; the only place that writes, including recordAuthEvent
lib/selectors.ts  all derived figures (KPIs, debts, series, best sellers, search)
lib/voice.ts      speech-to-entry parser used by the voice inbox (spoken numbers, units, customers)
lib/analytics.ts  login/user analysis over the append-only auth event log (see docs/analytics.md)
components/       AppShell, theme provider, UI primitives
app/(app)/        authenticated application screens
app/(auth)/       welcome, auth and onboarding
server/           WhatsApp webhook, extraction, SQLite ledger
```

Pages never touch seed arrays or compute totals themselves — they call the store and the selectors. Swapping `demoRepo` for a Supabase implementation is the intended path to a real backend.

## Demo-only (be honest with judges)

- **The hosted web app ships without a backend by default.** Set the two Supabase variables to turn on real accounts and sync; without them data lives in this browser's `localStorage`. (The optional WhatsApp message server in `server/` is separate.)
- **Voice entry is real, not simulated.** The browser's speech-recognition engine transcribes your note as you speak; the audio is not uploaded anywhere. Accuracy for Pidgin and strong accents varies by browser and device, so the parser's confidence score tells the trader which fields to check. Supporting Firefox/Safari would need a server-side Whisper endpoint.
- The AI assistant's answers are computed locally from your own figures, not by a model.
- Login, signup and password reset are demo screens — no account is created and no email is sent.
- Integrations (WhatsApp, AI service, Supabase) show as not connected on purpose.
- Data lives in this browser's `localStorage` unless Supabase is configured.

## Status

The frontend is complete and verified (`next build`, typecheck, all routes serving, hydration checked) and deployed to GitHub Pages. Voice entry works end to end in Chrome and Edge: record → live transcript → parsed entry → confirm → ledger, stock and debts update. An optional WhatsApp message server also handles typed sales and voice notes with a YES/NO confirmation step, backed by 12 passing tests, but WhatsApp is no longer required for the demo.

Built during [Zura Hack: Beta Edition](https://zura.com.ng) (7–20 Dec 2026), AI and agents track.

## Team

- Lawal Olayinka Awal
- AKINOLA SEGUN
