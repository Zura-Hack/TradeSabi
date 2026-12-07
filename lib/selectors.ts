import type { Db, Transaction } from './types';
import { daysAgo, dayKey, inRange, todayISO } from './format';

export const sales = (db: Db) => db.transactions.filter(t => t.kind === 'sale');
export const expenses = (db: Db) => db.transactions.filter(t => t.kind === 'expense');

export function paymentsFor(db: Db, saleId: string) {
  return db.transactions.filter(t => t.kind === 'payment' && t.saleId === saleId);
}
export function paidFor(db: Db, saleId: string) {
  return paymentsFor(db, saleId).reduce((a, t) => a + t.amount, 0);
}
export function balanceFor(db: Db, saleId: string) {
  const sale = db.transactions.find(t => t.id === saleId);
  return sale ? Math.max(0, sale.amount - paidFor(db, saleId)) : 0;
}

export type Debt = {
  sale: Transaction;
  customerName: string;
  customerId?: string;
  paid: number;
  balance: number;
  ageDays: number;
  overdue: boolean;
};

export function debits(db: Db): Debt[] {
  return sales(db)
    .map(sale => {
      const paid = paidFor(db, sale.id);
      const balance = Math.max(0, sale.amount - paid);
      const ageDays = Math.round((Date.now() - new Date(sale.date).getTime()) / 86400000);
      return {
        sale,
        customerName: db.customers.find(c => c.id === sale.customerId)?.name ?? 'Walk-in',
        customerId: sale.customerId,
        paid,
        balance,
        ageDays,
        overdue: balance > 0 && ageDays > 14,
      };
    })
    .filter(d => d.balance > 0)
    .sort((a, b) => b.ageDays - a.ageDays);
}

export function customerStats(db: Db, id: string) {
  const own = sales(db).filter(t => t.customerId === id);
  const purchases = own.reduce((a, t) => a + t.amount, 0);
  const paid = own.reduce((a, t) => a + paidFor(db, t.id), 0);
  return { count: own.length, purchases, paid, balance: Math.max(0, purchases - paid), sales: own };
}

export type Kpis = {
  sales: number; received: number; outstanding: number; expenses: number;
  cogs: number; grossProfit: number; transactions: number; cashIn: number;
};

export function kpis(db: Db, from?: string, to?: string): Kpis {
  const range = (t: Transaction) => inRange(t.date, from, to);
  const s = sales(db).filter(range);
  const e = expenses(db).filter(range);
  const ids = new Set(s.map(t => t.id));
  const received = db.transactions
    .filter(t => t.kind === 'payment' && range(t) && t.saleId && ids.has(t.saleId))
    .reduce((a, t) => a + t.amount, 0);
  const outstanding = s.reduce((a, t) => a + Math.max(0, t.amount - paidFor(db, t.id)), 0);
  const cogs = s.reduce((acc, t) => acc + t.lines.reduce((la, l) => {
    const p = db.products.find(p => p.id === l.productId);
    return la + (p ? p.costPrice * l.qty : 0);
  }, 0), 0);
  return {
    sales: s.reduce((a, t) => a + t.amount, 0),
    received,
    outstanding,
    expenses: e.reduce((a, t) => a + t.amount, 0),
    cogs,
    grossProfit: s.reduce((a, t) => a + t.amount, 0) - cogs,
    transactions: s.length + e.length,
    cashIn: received,
  };
}

export function series(db: Db, days: number) {
  const out: { key: string; label: string; sales: number; expenses: number }[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    // local date key, not toISOString() — that would shift by timezone
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({
      key,
      label: d.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric' }),
      sales: sales(db).filter(t => dayKey(t.date) === key).reduce((a, t) => a + t.amount, 0),
      expenses: expenses(db).filter(t => dayKey(t.date) === key).reduce((a, t) => a + t.amount, 0),
    });
  }
  return out;
}

export function bestSellers(db: Db, from?: string, to?: string, limit = 6) {
  const map = new Map<string, { name: string; qty: number; revenue: number }>();
  sales(db).filter(t => inRange(t.date, from, to)).forEach(t => t.lines.forEach(l => {
    const p = db.products.find(p => p.id === l.productId);
    const name = p?.name ?? l.description;
    const cur = map.get(name) ?? { name, qty: 0, revenue: 0 };
    cur.qty += l.qty;
    cur.revenue += l.qty * l.unitPrice;
    map.set(name, cur);
  }));
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit);
}

export const lowStock = (db: Db) => db.products.filter(p => p.stock <= p.lowStockAt);

export const awaitingVoice = (db: Db) => db.voiceItems.filter(v => v.status === 'awaiting');

export function txDescription(t: Transaction) {
  if (t.kind === 'expense') return t.notes || dbCat(t);
  if (t.kind === 'payment') return t.saleId ? `Payment on ${t.saleId}` : 'Payment';
  if (t.kind === 'refund') return t.notes || 'Refund';
  return t.lines.map(l => `${l.qty} × ${l.description}`).join(', ') || t.notes || 'Sale';
}
function dbCat(t: Transaction) { return t.categoryId ?? 'Expense'; }

export const paymentStatus = (db: Db, t: Transaction): 'paid' | 'partial' | 'credit' => {
  if (t.kind !== 'sale') return 'paid';
  const paid = paidFor(db, t.id);
  if (paid <= 0) return 'credit';
  return paid >= t.amount ? 'paid' : 'partial';
};

export function searchAll(db: Db, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return [] as { type: string; title: string; sub: string; href: string }[];
  const out: { type: string; title: string; sub: string; href: string }[] = [];
  db.customers.filter(c => c.name.toLowerCase().includes(needle) || c.phone.includes(needle))
    .slice(0, 4).forEach(c => out.push({ type: 'Customer', title: c.name, sub: c.phone, href: '/customers/' + c.id }));
  db.products.filter(p => p.name.toLowerCase().includes(needle))
    .slice(0, 4).forEach(p => out.push({ type: 'Product', title: p.name, sub: `${p.stock} ${p.unit} in stock`, href: '/products?focus=' + p.id }));
  db.suppliers.filter(s => s.name.toLowerCase().includes(needle))
    .slice(0, 3).forEach(s => out.push({ type: 'Supplier', title: s.name, sub: s.phone, href: '/suppliers' }));
  db.transactions.filter(t => t.id.toLowerCase().includes(needle) || txDescription(t).toLowerCase().includes(needle))
    .slice(0, 5).forEach(t => out.push({ type: t.kind, title: t.id, sub: txDescription(t), href: '/ledger?q=' + encodeURIComponent(t.id) }));
  return out;
}

export function monthlyExpenseSplit(db: Db) {
  const month = todayISO().slice(0, 7);
  const map = new Map<string, number>();
  expenses(db).filter(t => t.date.startsWith(month)).forEach(t => {
    const name = db.expenseCategories.find(c => c.id === t.categoryId)?.name ?? 'Other';
    map.set(name, (map.get(name) ?? 0) + t.amount);
  });
  return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function last7(db: Db) { return series(db, 7); }
export function last30(db: Db) { return series(db, 30); }
export { daysAgo, todayISO };
