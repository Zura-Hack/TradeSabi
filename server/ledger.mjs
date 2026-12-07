import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(process.env.DB_PATH ?? 'tradesabi.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY,
    trader TEXT NOT NULL,
    kind TEXT NOT NULL,
    item TEXT,
    qty REAL,
    unit_price REAL,
    customer TEXT,
    amount_paid REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )
`);

const insert = db.prepare(`
  INSERT INTO entries (trader, kind, item, qty, unit_price, customer, amount_paid, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const naira = (n) => 'N' + Number(n).toLocaleString('en-NG', { maximumFractionDigits: 0 });

export function add(trader, e) {
  const qty = e.qty ?? 1;
  const unit = e.unit_price ?? 0;
  const amount = Math.round(qty * unit);
  const paid = e.amount_paid ?? (e.kind === 'sale' && !e.customer ? amount : 0);
  insert.run(trader, e.kind, e.item ?? null, qty, unit, e.customer ?? null, paid, new Date().toISOString());
  return { qty, unit, amount, paid, credit: Math.max(amount - paid, 0) };
}

const sum = (rows, f) => rows.reduce((t, r) => t + f(r), 0);

export function summary(trader) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = db.prepare('SELECT * FROM entries WHERE trader = ?').all(trader);
  const month = today.slice(0, 7);
  const sales = rows.filter((r) => r.kind === 'sale');
  const debts = new Map();
  for (const r of sales) {
    if (!r.customer) continue;
    const owed = Math.round(r.qty * r.unit_price) - r.amount_paid;
    if (owed > 0) debts.set(r.customer, (debts.get(r.customer) ?? 0) + owed);
  }
  return {
    todaySales: sum(sales.filter((r) => r.created_at.startsWith(today)), (r) => Math.round(r.qty * r.unit_price)),
    monthSales: sum(sales.filter((r) => r.created_at.startsWith(month)), (r) => Math.round(r.qty * r.unit_price)),
    debts: [...debts].map(([customer, owed]) => ({ customer, owed })),
  };
}

export function reply(trader, line) {
  const s = summary(trader);
  const parts = [line];
  if (s.debts.length) parts.push(`Owed: ${s.debts.map((d) => `${d.customer} ${naira(d.owed)}`).join(', ')}`);
  parts.push(`Today: ${naira(s.todaySales)}`);
  return parts.join('\n');
}

export { naira };
