import { DatabaseSync } from 'node:sqlite';

// One file, one connection. On a host with a disk this survives restarts;
// on an ephemeral filesystem it resets on redeploy (see README).
const db = new DatabaseSync(process.env.DB_PATH ?? 'tradesabi.db');
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  trader TEXT NOT NULL,
  kind TEXT NOT NULL,
  item TEXT,
  qty REAL,
  unit_price REAL,
  customer TEXT,
  amount_paid REAL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pending (
  trader TEXT PRIMARY KEY,
  draft TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seen (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL
);
`);

export const naira = n => '₦' + Math.round(n).toLocaleString('en-NG');

export function add(trader, e) {
  const qty = Number(e.qty ?? 1);
  const unit = Number(e.unit_price ?? 0);
  const amount = Math.round(qty * unit);
  const customer = e.customer ?? null;
  const kind = e.kind === 'purchase' ? 'purchase' : 'sale';
  // A sale with a named customer is assumed unpaid unless they said otherwise.
  const fallbackPaid = kind === 'purchase' ? amount : customer ? 0 : amount;
  const paid = Math.max(0, Math.min(Number(e.amount_paid ?? fallbackPaid) || 0, amount));
  const createdAt = new Date().toISOString();

  const res = db
    .prepare(
      'INSERT INTO entries (trader, kind, item, qty, unit_price, customer, amount_paid, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(trader, kind, e.item ?? null, qty, unit, customer, paid, createdAt);

  return { id: Number(res.lastInsertRowid), kind, item: e.item ?? null, qty, unit_price: unit, customer, amount_paid: paid, amount };
}

// shortcut: timestamps are stored as UTC ISO and compared by prefix, so "today"
// is UTC today. Move to a per-trader timezone if traders outside WAT/WAT+1 matter.
export function summary(trader) {
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const rows = db.prepare('SELECT * FROM entries WHERE trader = ?').all(trader);

  const sales = rows.filter(r => r.kind === 'sale');
  const total = r => Math.round(Number(r.qty) * Number(r.unit_price));
  const sum = list => list.reduce((a, r) => a + total(r), 0);

  const todayRows = sales.filter(r => String(r.created_at).startsWith(today));
  const monthRows = sales.filter(r => String(r.created_at).startsWith(month));

  const owed = new Map();
  for (const r of sales) {
    const left = total(r) - Number(r.amount_paid ?? 0);
    if (r.customer && left > 0) owed.set(r.customer, (owed.get(r.customer) ?? 0) + left);
  }

  return {
    todaySales: sum(todayRows),
    todayCount: todayRows.length,
    monthSales: sum(monthRows),
    debts: [...owed].map(([customer, amount]) => ({ customer, owed: amount })),
  };
}

export function reply(trader, text) {
  const s = summary(trader);
  const owed = s.debts.reduce((a, d) => a + d.owed, 0);
  return [text, owed > 0 ? `Owed to you: ${naira(owed)}` : null, `Today: ${naira(s.todaySales)}`]
    .filter(Boolean)
    .join('\n');
}

// Idempotency: Meta retries webhooks. First sight of a message id returns true.
export function markSeen(id) {
  const res = db.prepare('INSERT OR IGNORE INTO seen (id, at) VALUES (?, ?)').run(id, new Date().toISOString());
  return Number(res.changes) === 1;
}

export function setPending(trader, draft) {
  db.prepare(
    'INSERT INTO pending (trader, draft, created_at) VALUES (?, ?, ?) ON CONFLICT(trader) DO UPDATE SET draft = excluded.draft, created_at = excluded.created_at'
  ).run(trader, JSON.stringify(draft), new Date().toISOString());
}

export function getPending(trader) {
  const row = db.prepare('SELECT draft FROM pending WHERE trader = ?').get(trader);
  return row ? JSON.parse(row.draft) : null;
}

export function clearPending(trader) {
  db.prepare('DELETE FROM pending WHERE trader = ?').run(trader);
}
