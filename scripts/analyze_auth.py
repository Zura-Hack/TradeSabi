#!/usr/bin/env python3
"""Analyze a TradeSabi auth export.

Two export formats are supported:

  Settings -> Data -> Export JSON   (tradesabi-data-YYYY-MM-DD.json)
  Settings -> Data -> Export CSV    (tradesabi-auth-YYYY-MM-DD.csv)

Usage:
    python scripts/analyze_auth.py tradesabi-data-2026-12-07.json
    python scripts/analyze_auth.py tradesabi-auth-2026-12-07.csv

Standard library only, so it runs without installing anything. The rows are
the same shape `lib/analytics.ts` computes in the browser, which keeps the
Python and TypeScript views in step.
"""

from __future__ import annotations

import csv
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path


def _parse_dt(value) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _parse_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in {"1", "true", "yes", "success"}


def load_events(path: Path) -> list[dict]:
    """Read either the full JSON export or the flat auth CSV."""
    if path.suffix.lower() == ".json":
        with path.open(encoding="utf-8") as fh:
            data = json.load(fh)
        raw = data.get("authEvents", data) if isinstance(data, dict) else data
    else:
        with path.open(newline="", encoding="utf-8") as fh:
            raw = list(csv.DictReader(fh))

    events = []
    for row in raw or []:
        events.append(
            {
                "kind": (row.get("kind") or "").strip(),
                "email": (row.get("email") or "").strip().lower(),
                "user_id": row.get("userId") or row.get("user_id") or "",
                "method": row.get("method") or "",
                "success": _parse_bool(row.get("success")),
                "at": _parse_dt(row.get("at") or row.get("timestamp")),
                "device": row.get("device") or "unknown",
                "source": row.get("source") or "",
                "reason": row.get("reason") or "",
            }
        )
    return events


def summarize(events: list[dict]) -> None:
    logins = [e for e in events if e["kind"] == "login" and e["success"]]
    failed = [e for e in events if e["kind"] == "failed_login"]
    logouts = [e for e in events if e["kind"] == "logout"]
    emails = {e["email"] for e in events if e["email"]}
    attempts = len(logins) + len(failed)
    success_rate = round(len(logins) / attempts * 100) if attempts else 0
    active_days = {e["at"].date() for e in logins if e["at"]}

    print("== Overview ==")
    print(f"Events total        : {len(events)}")
    print(f"Successful sign ins : {len(logins)}")
    print(f"Failed sign ins     : {len(failed)}")
    print(f"Success rate        : {success_rate}%")
    print(f"Sign ups            : {sum(e['kind'] == 'signup' for e in events)}")
    print(f"Sign outs           : {len(logouts)}")
    print(f"Password actions    : {sum(e['kind'].startswith('password_') for e in events)}")
    print(f"Accounts seen       : {len(emails)}")
    print(f"Active days         : {len(active_days)}")
    if logins:
        last = max(e["at"] for e in logins if e["at"])
        print(f"Last sign in        : {last.isoformat(sep=' ', timespec='minutes')}")

    if not events:
        return

    print("\n== By kind ==")
    for kind, count in Counter(e["kind"] for e in events).most_common():
        print(f"  {kind:<16} {count}")

    print("\n== Sign ins per day (last 30 days) ==")
    per_day = Counter(e["at"].date() for e in logins if e["at"])
    today = datetime.now().date()
    for offset in range(29, -1, -1):
        day = today - timedelta(days=offset)
        count = per_day.get(day, 0)
        bar = "#" * min(count, 40)
        print(f"  {day.isoformat()}  {count:>3} {bar}")

    print("\n== By hour of day ==")
    per_hour = Counter(e["at"].hour for e in logins if e["at"])
    for hour in range(24):
        count = per_hour.get(hour, 0)
        if count:
            print(f"  {hour:02d}:00  {count:>3} {'#' * min(count, 40)}")

    print("\n== By weekday ==")
    names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    per_weekday = Counter(e["at"].weekday() for e in logins if e["at"])
    for index, name in enumerate(names):
        print(f"  {name}  {per_weekday.get(index, 0):>3}")

    print("\n== By device ==")
    for device, count in Counter(e["device"] for e in logins).most_common():
        print(f"  {device:<10} {count}")

    reasons = Counter(e["reason"] for e in failed if e["reason"])
    if reasons:
        print("\n== Failure reasons ==")
        for reason, count in reasons.most_common():
            print(f"  {reason:<18} {count}")

    print("\n== Sessions ==")
    avg = average_session_minutes(events)
    print(f"  Average session : {avg} min")
    print(f"  Closed sessions : {len(sessions(events))}")


def sessions(events: list[dict]) -> list[tuple[dict, dict | None, int]]:
    """Pair each successful sign in with the next sign out."""
    rows = [
        e for e in events
        if (e["kind"] == "login" and e["success"]) or e["kind"] == "logout"
    ]
    rows = [e for e in rows if e["at"]]
    rows.sort(key=lambda e: e["at"])

    out: list[tuple[dict, dict | None, int]] = []
    open_login: dict | None = None
    for event in rows:
        if event["kind"] == "login":
            open_login = event
        elif open_login is not None:
            minutes = max(0, round((event["at"] - open_login["at"]).total_seconds() / 60))
            out.append((open_login, event, minutes))
            open_login = None
    if open_login is not None:
        out.append((open_login, None, 0))
    return out


def average_session_minutes(events: list[dict]) -> int:
    closed = [minutes for _, logout, minutes in sessions(events) if logout is not None]
    return round(sum(closed) / len(closed)) if closed else 0


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__.strip())
        return 2

    path = Path(argv[1])
    if not path.is_file():
        print(f"File not found: {path}", file=sys.stderr)
        return 1

    summarize(load_events(path))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
