# Auth & user analytics structure

How TradeSabi stores sign in activity and user details so the numbers can be
computed without scraping free text. Everything is plain objects in `Db`, so the
same shapes move to Supabase unchanged.

## The split: identity vs activity

| Where | What lives there | Changes |
| --- | --- | --- |
| `Db.user` | Current person: `id`, `name`, `email`, `role`, `phone`, `location`, `timezone`, `createdAt`, `lastLoginAt`, `loginCount` | Updated in place |
| `Db.authEvents` | Append-only log: one row per sign up, sign in, failed attempt, sign out, password action | Never mutated |

Keep identity on the user and everything that happened in the log. A report joins
`authEvents.userId` (or `email`) to `user.id`; it never parses a sentence to find
who or when.

## `AuthEvent`

```ts
type AuthEventKind =
  | 'signup' | 'login' | 'failed_login' | 'logout'
  | 'password_forgot' | 'password_reset';

type DeviceKind = 'mobile' | 'tablet' | 'desktop';

interface AuthEvent {
  id: string;
  kind: AuthEventKind;
  email: string;        // join key when userId is absent (e.g. failed sign in)
  userId?: string;      // links to Db.user.id
  method: 'password' | 'demo' | 'session';
  success: boolean;
  at: string;           // ISO timestamp
  device?: DeviceKind;
  source?: string;      // screen that raised it, e.g. 'login_page'
  reason?: string;      // why a failure happened, e.g. 'invalid_password'
}
```

Rules:

- One row per event. Never edit or delete a row after writing it.
- `success` is explicit so the same `kind` can describe success and failure.
- `source` and `reason` are short enums, not prose, so they group cleanly.
- Timestamps are ISO strings, stored in UTC; bucket by local day when reporting.

## Where events are raised

| Screen | Event |
| --- | --- |
| `/signup` | `signup` |
| `/login` (valid) | `login` |
| `/login` (invalid) | `failed_login` with `reason` |
| sidebar → Sign out | `logout` |
| `/forgot-password` | `password_forgot` |
| `/reset-password` | `password_reset` |

All writes go through one action: `actions.recordAuthEvent(event)`. It also keeps
`user.lastLoginAt` and `user.loginCount` in step on a successful sign in, so the
two sources can never disagree. `actions.signOut()` writes the `logout` row.

## Reading the data

Every figure is a pure function in `lib/analytics.ts`:

| Function | Answers |
| --- | --- |
| `authSummary(db, from?, to?)` | totals, success rate, active days, streak, unique accounts |
| `loginSeries(db, days)` | successful vs failed attempts per day |
| `loginsByHour` / `loginsByWeekday` | when people sign in |
| `deviceSplit` | mobile / tablet / desktop mix |
| `authSessions(db)` | pairs each sign in with the next sign out |
| `averageSessionMinutes(db)` | mean session length |
| `profileCompleteness(user)` | % of profile fields filled and what is missing |
| `recentAuthEvents(db, limit)` | newest events for an activity feed |

`Settings → Data → Usage & login analytics` renders `authSummary`,
`averageSessionMinutes`, `loginSeries` and `profileCompleteness` today. The rest
are ready for a dedicated reports screen.

## Exporting for Python

Settings → Data offers two downloads:

- **Export JSON** — the whole workspace, including `authEvents`.
- **Export CSV** — a flat, pandas-ready table of auth events only (one row per
  event, `success` as `1`/`0`).

`scripts/analyze_auth.py` reads either file and prints the same figures as the
in-app panel plus per-day, per-hour, weekday, device, failure-reason and session
breakdowns. It uses only the standard library:

```bash
python scripts/analyze_auth.py tradesabi-data-2026-12-07.json
python scripts/analyze_auth.py tradesabi-auth-2026-12-07.csv
```

With pandas the CSV is simply:

```python
import pandas as pd

df = pd.read_csv("tradesabi-auth-2026-12-07.csv", parse_dates=["at"])
logins = df[(df["kind"] == "login") & (df["success"] == 1)]
print(logins.groupby(logins["at"].dt.date).size())
```

Because the export is per browser (localStorage), this analyses one trader's
device. A hosted database turns the same tables into cross-user reporting —
see "Extending it (multi-user)".

## Extending it (multi-user)

The current demo has a single `Db.user`. To support teams later:

1. Store `users: User[]` next to `user`, and point `authEvents.userId` at the row.
2. Keep `authEvents` append-only; add a `workspaceId` field for tenancy.
3. Every existing selector already filters `authEvents`, so per-user or per-team
   reports only need a `where userId = ?` pass — no shape change.

## Migration

`Db.version` is `3`. `lib/services.ts` `migrate()` upgrades a saved version 2
workspace by adding `user.id`, `user.timezone`, `user.createdAt`,
`user.loginCount` and an empty `authEvents` array, so existing traders keep their
books. Bump the version and add a branch to `migrate()` for any future shape
change.
