import type { AuthEvent, Db, User } from './types';
import { dayKey } from './format';

/**
 * Read-only analytics over the append-only `authEvents` log and the `user`
 * record. Nothing here mutates the workspace: pages call these the same way
 * they call `selectors.ts`, so totals are computed in one place.
 */

/** Best-effort device bucket from the user agent, for the `device` field. */
export function deviceKind(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function authEventsInRange(db: Db, from?: string, to?: string): AuthEvent[] {
  const lo = from ? from.slice(0, 10) : undefined;
  const hi = to ? to.slice(0, 10) : undefined;
  return db.authEvents.filter(e => {
    const d = dayKey(e.at);
    if (lo && d < lo) return false;
    if (hi && d > hi) return false;
    return true;
  });
}

export type AuthSummary = {
  total: number;
  logins: number;
  failedLogins: number;
  signups: number;
  logouts: number;
  passwordResets: number;
  uniqueEmails: number;
  successRate: number; // 0-100
  avgLoginsPerActiveDay: number;
  activeDays: number;
  streakDays: number;
  lastLoginAt?: string;
};

export function authSummary(db: Db, from?: string, to?: string): AuthSummary {
  const events = authEventsInRange(db, from, to);
  const logins = events.filter(e => e.kind === 'login' && e.success);
  const failed = events.filter(e => e.kind === 'failed_login');
  const emailSet = new Set(events.map(e => e.email.toLowerCase()).filter(Boolean));
  const activeDays = new Set(logins.map(e => dayKey(e.at)));
  const attempts = logins.length + failed.length;
  const loginTimes = logins.map(e => e.at).sort();

  return {
    total: events.length,
    logins: logins.length,
    failedLogins: failed.length,
    signups: events.filter(e => e.kind === 'signup').length,
    logouts: events.filter(e => e.kind === 'logout').length,
    passwordResets: events.filter(e => e.kind === 'password_reset').length,
    uniqueEmails: emailSet.size,
    successRate: attempts ? Math.round((logins.length / attempts) * 100) : 0,
    avgLoginsPerActiveDay: activeDays.size ? Math.round((logins.length / activeDays.size) * 10) / 10 : 0,
    activeDays: activeDays.size,
    streakDays: loginStreak(db),
    lastLoginAt: loginTimes.length ? loginTimes[loginTimes.length - 1] : undefined,
  };
}

const keyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Consecutive days with a successful sign in, ending today (or yesterday). */
export function loginStreak(db: Db): number {
  const days = new Set(
    db.authEvents.filter(e => e.kind === 'login' && e.success).map(e => dayKey(e.at)),
  );
  const cursor = new Date();
  if (!days.has(keyOf(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(keyOf(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export type LoginPoint = { key: string; label: string; logins: number; failed: number };

/** Successful and failed attempts per calendar day for the last `days` days. */
export function loginSeries(db: Db, days = 30): LoginPoint[] {
  const out: LoginPoint[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = keyOf(d);
    const day = db.authEvents.filter(e => dayKey(e.at) === key);
    out.push({
      key,
      label: d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }),
      logins: day.filter(e => e.kind === 'login' && e.success).length,
      failed: day.filter(e => e.kind === 'failed_login').length,
    });
  }
  return out;
}

/** Sign ins grouped by hour of day (0-23) — useful for when-to-notify. */
export function loginsByHour(db: Db, from?: string, to?: string) {
  const counts = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  authEventsInRange(db, from, to)
    .filter(e => e.kind === 'login' && e.success)
    .forEach(e => { counts[new Date(e.at).getHours()].count += 1; });
  return counts;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function loginsByWeekday(db: Db, from?: string, to?: string) {
  const counts = WEEKDAYS.map(day => ({ day, count: 0 }));
  authEventsInRange(db, from, to)
    .filter(e => e.kind === 'login' && e.success)
    .forEach(e => { counts[new Date(e.at).getDay()].count += 1; });
  return counts;
}

export function deviceSplit(db: Db, from?: string, to?: string) {
  const map = new Map<string, number>();
  authEventsInRange(db, from, to)
    .filter(e => e.kind === 'login' && e.success)
    .forEach(e => {
      const name = e.device ?? 'unknown';
      map.set(name, (map.get(name) ?? 0) + 1);
    });
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export type Session = { login: AuthEvent; logout?: AuthEvent; minutes: number };

/** Pair each sign in with the next sign out to measure session length. */
export function authSessions(db: Db): Session[] {
  const rows = db.authEvents
    .filter(e => (e.kind === 'login' && e.success) || e.kind === 'logout')
    .sort((a, b) => a.at.localeCompare(b.at));
  const out: Session[] = [];
  let open: AuthEvent | null = null;

  for (const e of rows) {
    if (e.kind === 'login') {
      open = e;
    } else if (open) {
      const minutes = Math.max(0, Math.round((new Date(e.at).getTime() - new Date(open.at).getTime()) / 60000));
      out.push({ login: open, logout: e, minutes });
      open = null;
    }
  }
  if (open) out.push({ login: open, minutes: 0 });
  return out;
}

export function averageSessionMinutes(db: Db): number {
  const closed = authSessions(db).filter(s => s.logout);
  if (!closed.length) return 0;
  const total = closed.reduce((a, s) => a + s.minutes, 0);
  return Math.round(total / closed.length);
}

export function recentAuthEvents(db: Db, limit = 10): AuthEvent[] {
  return [...db.authEvents].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export function profileCompleteness(user: User): { score: number; missing: string[] } {
  const checks: [string, boolean][] = [
    ['name', !!user.name.trim()],
    ['email', !!user.email.trim()],
    ['phone', !!user.phone?.trim()],
    ['location', !!user.location?.trim()],
    ['timezone', !!user.timezone?.trim()],
    ['role', !!user.role?.trim()],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([key]) => key);
  return { score: Math.round(((checks.length - missing.length) / checks.length) * 100), missing };
}
