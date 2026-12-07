'use client';
import { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Download, FileBarChart, HandCoins, Package, Printer, Receipt, ShoppingBag, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { bestSellers, customerStats, expenses, kpis, lowStock, paidFor } from '@/lib/selectors';
import type { Transaction } from '@/lib/types';
import { csv, dayKey, daysAgo, download, fmtDate, inRange, naira, todayISO } from '@/lib/format';
import { Card, Empty, PageHead, Stat } from '@/components/ui';

type Preset = 'today' | '7d' | '30d' | 'month' | 'last' | 'all' | 'custom';
type Point = { label: string; sales: number; expenses: number; key?: string };

const PRESETS: { id: Exclude<Preset, 'custom'>; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'month', label: 'This month' },
  { id: 'last', label: 'Last month' },
  { id: 'all', label: 'All time' },
];

const keyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayKey = () => todayISO().slice(0, 10);

function presetRange(p: Exclude<Preset, 'custom'>): { from: string; to: string } {
  const now = new Date();
  const today = keyOf(now);
  switch (p) {
    case 'today': return { from: today, to: today };
    case '7d': return { from: daysAgo(6).slice(0, 10), to: today };
    case '30d': return { from: daysAgo(29).slice(0, 10), to: today };
    case 'month': return { from: keyOf(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
    case 'last':
      return {
        from: keyOf(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: keyOf(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    case 'all': return { from: '', to: '' };
  }
}

export default function ReportsPage() {
  const { db, actions } = useDb();
  const [preset, setPreset] = useState<Preset>('month');
  const [from, setFrom] = useState(() => presetRange('month').from);
  const [to, setTo] = useState(() => presetRange('month').to);

  const lo = from || undefined;
  const hi = to || undefined;

  const k = useMemo(() => kpis(db, lo, hi), [db, lo, hi]);
  const top = useMemo(() => bestSellers(db, lo, hi, 8), [db, lo, hi]);

  const chart = useMemo<Point[]>(() => {
    let start = from;
    let end = to;
    if (!start) {
      const dates = db.transactions.map(t => dayKey(t.date)).sort();
      start = dates[0] ?? todayKey();
    }
    if (!end) end = todayKey();
    const startD = new Date(`${start}T00:00:00`);
    const endD = new Date(`${end}T00:00:00`);
    const days = Math.round((endD.getTime() - startD.getTime()) / 86400000) + 1;

    if (days > 92) {
      const out: Point[] = [];
      const index = new Map<string, number>();
      const cur = new Date(startD.getFullYear(), startD.getMonth(), 1);
      const last = new Date(endD.getFullYear(), endD.getMonth(), 1);
      while (cur.getTime() <= last.getTime()) {
        index.set(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`, out.length);
        out.push({
          label: cur.toLocaleDateString('en-NG', { month: 'short', year: '2-digit' }),
          sales: 0, expenses: 0,
        });
        cur.setMonth(cur.getMonth() + 1);
      }
      db.transactions.forEach(t => {
        if (!inRange(t.date, start, end)) return;
        const i = index.get(t.date.slice(0, 7));
        if (i === undefined) return;
        if (t.kind === 'sale') out[i].sales += t.amount;
        else if (t.kind === 'expense') out[i].expenses += t.amount;
      });
      return out;
    }

    const out: Point[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate() + i);
      out.push({
        key: keyOf(d),
        label: d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }),
        sales: 0, expenses: 0,
      });
    }
    const index = new Map(out.map((p, i) => [p.key, i]));
    db.transactions.forEach(t => {
      const i = index.get(dayKey(t.date));
      if (i === undefined) return;
      if (t.kind === 'sale') out[i].sales += t.amount;
      else if (t.kind === 'expense') out[i].expenses += t.amount;
    });
    return out;
  }, [db, from, to]);

  const customers = useMemo(() => {
    return db.customers
      .map(c => {
        const st = customerStats(db, c.id);
        const own = st.sales.filter(t => inRange(t.date, lo, hi));
        const purchases = own.reduce((a, t) => a + t.amount, 0);
        const paid = own.reduce((a, t) => a + paidFor(db, t.id), 0);
        return {
          id: c.id, name: c.name, count: own.length, purchases, paid,
          balance: Math.max(0, purchases - paid),
        };
      })
      .filter(c => c.count > 0)
      .sort((a, b) => b.purchases - a.purchases);
  }, [db, lo, hi]);

  const expSplit = useMemo(() => {
    const map = new Map<string, number>();
    expenses(db).filter(t => inRange(t.date, lo, hi)).forEach(t => {
      const name = db.expenseCategories.find(c => c.id === t.categoryId)?.name ?? 'Uncategorised';
      map.set(name, (map.get(name) ?? 0) + t.amount);
    });
    const rows = [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    return { rows, total: rows.reduce((a, r) => a + r.value, 0) };
  }, [db, lo, hi]);

  const inventory = useMemo(() => ({
    products: db.products.length,
    units: db.products.reduce((a, p) => a + p.stock, 0),
    value: db.products.reduce((a, p) => a + p.costPrice * p.stock, 0),
    low: lowStock(db),
  }), [db]);

  const breakdown = useMemo(() => {
    const kinds: { kind: Transaction['kind']; label: string }[] = [
      { kind: 'sale', label: 'Sales' },
      { kind: 'payment', label: 'Payments' },
      { kind: 'expense', label: 'Expenses' },
      { kind: 'refund', label: 'Refunds' },
    ];
    return kinds.map(({ kind, label }) => {
      const list = db.transactions.filter(t => t.kind === kind && inRange(t.date, lo, hi));
      return { kind, label, count: list.length, value: list.reduce((a, t) => a + t.amount, 0) };
    });
  }, [db, lo, hi]);

  const fmt = db.settings.dateFormat;
  const showDate = (k: string) => fmtDate(`${k}T12:00:00`, fmt);
  const rangeLabel = from || to
    ? `${from ? showDate(from) : 'Start'} – ${to ? showDate(to) : 'Today'}`
    : 'All time';

  function applyPreset(p: Exclude<Preset, 'custom'>) {
    const r = presetRange(p);
    setPreset(p);
    setFrom(r.from);
    setTo(r.to);
  }

  function exportReport() {
    const rows: (string | number)[][] = [
      ['TradeSabi report', rangeLabel],
      ['Generated', new Date().toLocaleString('en-NG')],
      [],
      ['Summary'],
      ['Sales revenue', k.sales],
      ['Cash received', k.received],
      ['Outstanding debt', k.outstanding],
      ['Expenses', k.expenses],
      ['Gross profit', k.grossProfit],
      ['Transactions', k.transactions],
      [],
      ['Best-selling products'],
      ['Product', 'Qty sold', 'Revenue'],
      ...top.map(p => [p.name, p.qty, p.revenue] as (string | number)[]),
      [],
      ['Customer performance'],
      ['Customer', 'Purchases', 'Paid', 'Balance'],
      ...customers.map(c => [c.name, c.purchases, c.paid, c.balance] as (string | number)[]),
      [],
      ['Expenses by category'],
      ['Category', 'Amount'],
      ...expSplit.rows.map(r => [r.name, r.value] as (string | number)[]),
      [],
      ['Inventory'],
      ['Products', inventory.products],
      ['Units in stock', inventory.units],
      ['Stock value at cost', inventory.value],
      ['Low-stock products', inventory.low.map(p => p.name).join('; ')],
      [],
      ['Transaction breakdown'],
      ['Kind', 'Count', 'Value'],
      ...breakdown.map(b => [b.label, b.count, b.value] as (string | number)[]),
    ];
    download(`tradesabi-report-${from || 'all'}-to-${to || 'today'}.csv`, csv(rows));
    actions.toast('Report exported');
  }

  return (
    <>
      <PageHead
        eyebrow="Insights"
        title="Reports"
        subtitle="Sales, spending, customers and stock for the period you choose."
        actions={<>
          <button className="btn btn-secondary" onClick={exportReport}><Download size={15} /> Export CSV</button>
          <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print</button>
        </>}
      />

      <div style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="row-between wrap" style={{ gap: 10 }}>
            <div className="chips">
              {PRESETS.map(p => (
                <button key={p.id} className={`chip ${preset === p.id ? 'active' : ''}`}
                  onClick={() => applyPreset(p.id)}>{p.label}</button>
              ))}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input className="input" type="date" aria-label="From date" style={{ width: 150 }} value={from}
                onChange={e => { setFrom(e.target.value); setPreset('custom'); }} />
              <span className="small muted">to</span>
              <input className="input" type="date" aria-label="To date" style={{ width: 150 }} value={to}
                onChange={e => { setTo(e.target.value); setPreset('custom'); }} />
            </div>
          </div>
          <div className="row small muted" style={{ marginTop: 10 }}>
            <FileBarChart size={14} /> Showing figures for <b style={{ color: 'var(--text)' }}>{rangeLabel}</b>
          </div>
        </Card>
      </div>

      <div className="note" style={{ marginBottom: 16 }}>
        <b>Demo data.</b> These figures come from the sample business data in this browser. They are not a tax or accounting record.
      </div>

      <div className="grid grid-3" style={{ marginBottom: 16 }}>
        <Stat label="Sales revenue" value={naira(k.sales)} icon={<Wallet size={15} />}
          foot={`${breakdown[0].count} sales in this period`} />
        <Stat label="Cash received" value={naira(k.received)} icon={<HandCoins size={15} />} tone="blue"
          foot="Payments collected against these sales" />
        <Stat label="Outstanding debt" value={naira(k.outstanding)} icon={<Users size={15} />} tone="warn"
          foot="Unpaid balance on sales in this period" />
        <Stat label="Expenses" value={naira(k.expenses)} icon={<ShoppingBag size={15} />} tone="danger"
          foot={`${breakdown[2].count} expense records`} />
        <Stat label="Gross profit" value={naira(k.grossProfit)} icon={<TrendingUp size={15} />}
          foot="Sales revenue minus cost of goods sold" />
        <Stat label="Transactions" value={String(k.transactions)} icon={<Receipt size={15} />}
          foot="Sales and expenses combined" />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="card-head" style={{ padding: '0 0 14px', borderBottom: 0 }}>
            <div><h2>Sales vs expenses</h2><p>{rangeLabel}</p></div>
          </div>
          {!chart.length ? (
            <p className="small muted" style={{ margin: 0 }}>No activity in this period.</p>
          ) : (
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barGap={2}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={20}
                    tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }}
                    tickFormatter={v => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                  <Tooltip formatter={v => naira(Number(v))}
                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12, color: 'var(--text)' }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sales" name="Sales" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="expenses" name="Expenses" fill="var(--danger)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 16 }}>
        <Card>
          <div className="card-head">
            <div><h2>Best-selling products</h2><p>Ranked by revenue in this period</p></div>
          </div>
          {!top.length ? (
            <Empty icon={<Package size={18} />} title="No sales in this period" body="Choose a wider date range to see best sellers." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data">
                <thead><tr><th>Product</th><th>Qty sold</th><th>Revenue</th></tr></thead>
                <tbody>
                  {top.map(p => (
                    <tr key={p.name}>
                      <td><b>{p.name}</b></td>
                      <td className="small">{p.qty}</td>
                      <td className="money">{naira(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="card-head">
            <div><h2>Expenses by category</h2><p>{naira(expSplit.total)} across {expSplit.rows.length} categor{expSplit.rows.length === 1 ? 'y' : 'ies'}</p></div>
          </div>
          <div className="card-pad">
            {!expSplit.rows.length ? (
              <p className="small muted" style={{ margin: 0 }}>No expenses in this period.</p>
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                {expSplit.rows.map(r => {
                  const percent = expSplit.total === 0 ? 0 : Math.round((r.value / expSplit.total) * 100);
                  return (
                    <div key={r.name}>
                      <div className="row-between" style={{ marginBottom: 5 }}>
                        <span className="small strong">{r.name}</span>
                        <span className="small muted">{naira(r.value)} · {percent}%</span>
                      </div>
                      <div className="progress"><span style={{ width: `${percent}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Card>
          <div className="card-head">
            <div><h2>Customer performance</h2><p>{customers.length} customer{customers.length === 1 ? '' : 's'} bought in this period</p></div>
          </div>
          {!customers.length ? (
            <Empty icon={<Users size={18} />} title="No customer sales in this period" body="Widen the date range or record a sale to see customers here." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data">
                <thead><tr><th>Customer</th><th>Purchases</th><th>Paid</th><th>Balance</th></tr></thead>
                <tbody>
                  {customers.map(c => (
                    <tr key={c.id}>
                      <td><b>{c.name}</b><span className="cell-sub">{c.count} purchase{c.count === 1 ? '' : 's'}</span></td>
                      <td className="money">{naira(c.purchases)}</td>
                      <td className="money">{naira(c.paid)}</td>
                      <td>{c.balance > 0
                        ? <span className="badge warn">{naira(c.balance)}</span>
                        : <span className="badge ok">Settled</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-2">
        <Card>
          <div className="card-head"><div><h2>Inventory summary</h2><p>Current stock position</p></div></div>
          <div className="card-pad">
            <div className="grid grid-3" style={{ gap: 10 }}>
              <div>
                <div className="tiny muted">Products</div>
                <div className="money" style={{ marginTop: 3 }}>{inventory.products}</div>
              </div>
              <div>
                <div className="tiny muted">Units in stock</div>
                <div className="money" style={{ marginTop: 3 }}>{inventory.units}</div>
              </div>
              <div>
                <div className="tiny muted">Stock value</div>
                <div className="money" style={{ marginTop: 3 }}>{naira(inventory.value)}</div>
              </div>
            </div>
            <div className="divider" />
            <div className="small strong" style={{ marginBottom: 8 }}>Low stock ({inventory.low.length})</div>
            {!inventory.low.length ? (
              <p className="small muted" style={{ margin: 0 }}>Everything is above its reorder level.</p>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                {inventory.low.map(p => (
                  <div key={p.id} className="row-between">
                    <span className="small truncate">{p.name}</span>
                    <span className="badge danger">{p.stock} {p.unit}{p.stock === 1 ? '' : 's'} left</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <div className="card-head"><div><h2>Transaction breakdown</h2><p>Counts and value by kind</p></div></div>
          <div className="card-pad">
            <div className="stack" style={{ gap: 12 }}>
              {breakdown.map(b => (
                <div key={b.kind} className="row-between">
                  <span className="row" style={{ gap: 8 }}>
                    <span className="badge">{b.label}</span>
                    <span className="small muted">{b.count} record{b.count === 1 ? '' : 's'}</span>
                  </span>
                  <span className="money">{naira(b.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
