# Frontend plan and progress

Phase 1 of the build sequence: complete the web frontend before any backend work.

## Sequence

1. Frontend (this branch)
2. Test and approve frontend
3. Backend architecture
4. Supabase database and auth
5. In-browser voice transcription and entry parsing
6. *(superseded — no messaging channel; voice lives inside the app)*
7. End-to-end testing
8. Deployment

## Done on `feat/frontend-complete`

- Application shell: sidebar, mobile drawer, topbar, breadcrumbs, `Ctrl/Cmd+K` global search
- Design tokens + full light / dark / system theme with no flash on load
- Data layer: typed models, deterministic seed, localStorage repository behind a swappable interface, single store, shared selectors
- Overview, ledger, voice inbox, products, customers (+ profile), debts, expenses, suppliers, reports, assistant, notifications, settings
- Auth and onboarding screens: welcome, login, signup, forgot/reset password, 3-step business setup
- CSV exports, print layout, form validation, confirmations, toasts, empty and loading states
- README rewritten with screens, architecture and demo-only disclosures

## Verification actually run

```bash
npx tsc --noEmit     # clean
npm run build        # 20 routes, success
npx next start -p 3100
```

- All 19 routes return 200.
- Headless browser check: sidebar and seeded figures render after hydration, low-stock badges show, chart data is non-zero.
- Dashboard figures checked: sales ₦8,076,600 / received ₦6,186,900 / outstanding ₦1,889,700 / expenses ₦2,052,000.

## Known limitations

- No backend, auth server or database. All data is `localStorage`.
- Voice transcription, confidence and assistant answers are simulated and labelled as such.
- `npm run lint` has no `eslint.config.*` to run against.
- `npm audit` reports 1 moderate and 1 high advisory, not yet reviewed.
- Expense notes are folded into the description (the store's `addExpense` takes no `notes`).
- Supplier payables are not modelled; the supplier page shows spend instead.
- `?new=1` is read on mount, so re-navigating to the same page will not reopen the modal.

## Next

Done since: `TradeSabiRepo` now has a Supabase implementation (accounts + per-user workspace sync), voice transcription runs in the browser with the local `lib/voice.ts` parser, and the app is deployed on Vercel and GitHub Pages.
