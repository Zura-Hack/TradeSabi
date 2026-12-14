# TradeSabi

Voice-note sales bookkeeping for Nigerian market traders.

A trader taps record and says — *"I sell three bag rice, forty-five thousand each, Chidi carry two thousand"* — and TradeSabi writes the books: it transcribes the note as they speak, fills in the entry, and the trader confirms it. Sales, daily total, who owes what. No forms, no typing.

**Live app:** https://tradesabi.vercel.app · **Mirror:** https://zura-hack.github.io/TradeSabi/

## The problem

Millions of small traders in Nigeria keep their books in their head or a notebook. They cannot tell you today's sales, profit, or how much customers owe them. Existing bookkeeping apps assume comfort with forms and accounting terms, and ask for typing a trader may not want to do with a customer waiting.

## What it does

- Speak the sale in English or Pidgin; the app transcribes it live in the browser and fills in the entry
- Review and confirm before anything touches the books — uncertain entries never save themselves
- Daily total, all-time total, and a list of debtors on request
- Every entry gets a reference code the trader can quote to a customer
- Inventory and profit are derived from the ledger — no separate module to maintain
- Real accounts: sign up and the workspace follows you on any device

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
| `/welcome`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/setup` | Onboarding and authentication |

Light, dark and system themes work across every screen. Keyboard: `Ctrl/Cmd+K` opens global search.

## Live demo

**Primary:** **https://tradesabi.vercel.app** — the full Next.js app on Vercel, connected to Supabase.

**Mirror:** **https://zura-hack.github.io/TradeSabi/** — deployed from `main` to GitHub Pages by `.github/workflows/deploy.yml`, a static export (`GITHUB_PAGES=true`) with the same Supabase backend.

**Demo account:** `demo@tradesabi.app` / `tradesabi123` — the email is prefilled on `/login`. You can also create your own account on `/signup`.

**Voice entry** works in **Chrome or Edge** (desktop or Android): open `/voice`, tap the mic, allow the microphone, and speak. The browser's speech-recognition engine transcribes as you talk — the audio is never uploaded — and the parsed entry opens for confirmation. Firefox and Safari do not support in-browser speech recognition, so the page offers "Type it instead".

First sign-in seeds a demo business (Awal Stores): 12 products, 8 customers, 56 days of sales, open debts, three voice notes awaiting confirmation and a handful of notifications. **Settings → Data → Reset demo data** puts it back.

## Run locally

Needs Node 18.18+.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
```

Put the two Supabase variables below in `.env.local` to run against the real backend; without them the app stores everything in `localStorage`.

## Supabase backend

The app uses Supabase for accounts (email + password) and storage. One `workspaces` row per user holds the whole workspace document (transactions, products, customers, settings, notifications) as `jsonb`. Row-level security makes a row readable and writable only by its owner.

To point a fork at your own project:

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste `supabase/schema.sql`, run it. That creates the `workspaces` table, its "own workspace" policy and the table grants.
3. In **Authentication → Sign In / Providers → Email**, turn **Confirm email** off for the demo. Otherwise every sign-up also sends a mail, and Supabase's built-in mailer rate-limits quickly.
4. Copy **Project URL** and the **anon public** key from **Project Settings → API**.
5. Put them in `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   ```

6. On Vercel, add the same two names under **Project → Settings → Environment Variables** and redeploy. On GitHub Pages, add them as repository **Variables** (`Settings → Secrets and variables → Actions → Variables`).

How it behaves:

- Sign up or sign in on `/signup` or `/login`; the password never touches our code.
- Saves are debounced, so a burst of edits writes once.
- With the variables unset, the app falls back to the `localStorage` demo and keeps working.
- The anon key is designed to be public in the browser; RLS is what stops another user from reading your row. Never put the `service_role` key in `NEXT_PUBLIC_*`.

## Architecture

```
lib/types.ts      data model — money is integer naira everywhere
lib/format.ts     naira/date formatting, CSV download, ids, growth
lib/seed.ts       deterministic demo data
lib/supabase.ts   Supabase client, enabled only when the two env vars exist
lib/services.ts   TradeSabiRepo: load/save/reset behind one interface (localStorage or Supabase) + Db migrations
lib/store.tsx     React context + actions; the only place that writes, including recordAuthEvent
lib/selectors.ts  all derived figures (KPIs, debts, series, best sellers, search)
lib/voice.ts      speech-to-entry parser used by the voice inbox (spoken numbers, units, customers)
lib/analytics.ts  login/user analysis over the append-only auth event log (see docs/analytics.md)
components/       AppShell, theme provider, UI primitives
app/(app)/        application screens
app/(auth)/       welcome, auth and onboarding
supabase/         schema.sql — workspaces table, RLS policy, grants
```

Pages never touch seed arrays or compute totals themselves — they call the store and the selectors. The store talks to `TradeSabiRepo`, so the storage backend is a one-file swap.

## Deployments

- **Vercel** (primary): normal `next build`. Not git-linked yet — redeploy with `npx vercel deploy --prod`, or connect the repo in Vercel → Settings → Git for auto-deploys.
- **GitHub Pages** (mirror): every push to `main` rebuilds the static export via `.github/workflows/deploy.yml`.

## Demo-only (be honest with judges)

- **Voice entry is real.** The browser's speech-recognition engine transcribes your note as you speak; the audio is not uploaded anywhere. Accuracy for Pidgin and strong accents varies by browser and device, so each draft shows how many fields were filled in and the trader confirms every entry before it is saved. Supporting Firefox/Safari would need a server-side speech-to-text endpoint.
- **The assistant's answers are computed locally** from your own figures, not generated by a language model.
- **Password reset and the "forgot password" screens** are demo screens — no email is sent.
- **Integrations** (receipts, reminders, an AI service) are shown as coming soon, not connected.
- Without Supabase configured, data lives in this browser's `localStorage`.

## Status

Complete and deployed: 19 screens, real accounts and sync on Supabase, live in-browser voice entry (record → transcript → parsed draft → confirm → ledger, stock and debts update), light/dark/system themes, CSV exports and reports. Verified with `next build`, `tsc --noEmit`, live route checks and a Supabase round-trip (sign-in, write, read-back, and an unauthenticated read returning zero rows).

Built during [Zura Hack: Beta Edition](https://zura.com.ng) (7–20 Dec 2026), AI and agents track.

## Team

- Lawal Olayinka Awal
- AKINOLA SEGUN
