# TradeSabi

Voice-note sales bookkeeping for Nigerian market traders.

A trader sends a voice note on WhatsApp — *"I sell three bag rice, forty-five thousand each, Chidi carry two thousand"* — and TradeSabi writes the books: sales, daily total, who owes what, and a receipt reference. No app, no forms, no typing.

## The problem

Millions of small traders in Nigeria keep their books in their head or a notebook. They cannot tell you today's sales, profit, or how much customers owe them. Existing bookkeeping apps assume literacy in forms, smartphone storage and data — the traders who need it most use WhatsApp.

## What it does

- Send a voice note in English or Pidgin, get a confirmed ledger entry back
- Daily total, all-time total, and a list of debtors on request
- Every entry gets a reference code the trader can quote to a customer
- Inventory and profit are derived from the ledger — no separate module to maintain

## Screens

| Route | What it does |
| --- | --- |
| `/` | Overview: sales, cash received, outstanding debt, expenses, gross profit, 30-day chart, low stock, recent activity |
| `/ledger` | Transaction ledger — search, filter by type/status/date/customer, sort, paginate, view/edit/delete, CSV export, record a sale with a line editor |
| `/voice` | Voice inbox — record or upload a note, review the extracted entry, confirm before it reaches the ledger, inbox history |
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

## Run locally

**Web frontend** — needs Node 18.18+.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm test           # message-server extractor tests
```

First load seeds a demo business (Awal Stores): 12 products, 8 customers, 56 days of sales, open debts, three voice notes awaiting confirmation and a handful of notifications. Everything you do is saved in `localStorage`; **Settings → Data → Reset demo data** puts it back.

**Message server** (WhatsApp webhook + SQLite ledger, used during development):

```bash
cp .env.example .env   # set VERIFY_TOKEN; add WHATSAPP_TOKEN/PHONE_NUMBER_ID to send real messages
npm run server:dev     # http://localhost:3001/webhook
npm test
```

Without `LLM_API_KEY` the extractor falls back to a rule-based parser, so the demo works offline.

## Architecture

```
lib/types.ts      data model — money is integer naira everywhere
lib/format.ts     naira/date formatting, CSV download, ids, growth
lib/seed.ts       deterministic demo data
lib/services.ts   TradeSabiRepo: load/save/reset behind one interface (localStorage today, Supabase later) + Db migrations
lib/store.tsx     React context + actions; the only place that writes, including recordAuthEvent
lib/selectors.ts  all derived figures (KPIs, debts, series, best sellers, search)
lib/analytics.ts  login/user analysis over the append-only auth event log (see docs/analytics.md)
components/       AppShell, theme provider, UI primitives
app/(app)/        authenticated application screens
app/(auth)/       welcome, auth and onboarding
server/           WhatsApp webhook, extraction, SQLite ledger
```

Pages never touch seed arrays or compute totals themselves — they call the store and the selectors. Swapping `demoRepo` for a Supabase implementation is the intended path to a real backend.

## Demo-only (be honest with judges)

- **This is frontend-only.** No backend, database, auth server or API is connected in the web app.
- Voice transcription, confidence scores and AI answers are **simulated**; recorded audio never leaves the browser. The assistant's answers are computed locally from the demo data, not by a model.
- Login, signup and password reset are demo screens — no account is created and no email is sent.
- Integrations (WhatsApp, AI service, Supabase) show as not connected on purpose.
- Data lives in this browser's `localStorage`.

## Status

The complete frontend is implemented and verified (`next build`, typecheck, all routes serving, SSR + hydration checked). The WhatsApp message server handles text sales end to end; wiring the web app to it — real transcription, receipts and a hosted database — is next.

Built during [Zura Hack: Beta Edition](https://zura.com.ng) (7–20 Dec 2026), AI and agents track.

## Team

- Lawal Olayinka Awal
- AKINOLA SEGUN
