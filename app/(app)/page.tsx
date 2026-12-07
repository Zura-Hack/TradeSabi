'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Bot, HandCoins, Mic, Package, Plus, Receipt, ShoppingBag, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { awaitingVoice, bestSellers, debits, kpis, last7, lowStock, paymentStatus, series, txDescription } from '@/lib/selectors';
import { fmtDate, growth, naira } from '@/lib/format';
import { Card, PageHead, Stat, StatusBadge } from '@/components/ui';

export default function OverviewPage() {
  const { db } = useDb();
  const k = useMemo(() => kpis(db), [db]);
  const week = useMemo(() => last7(db), [db]);
  const daily = useMemo(() => series(db, 30), [db]);
  const debts = useMemo(() => debits(db), [db]);
  const low = useMemo(() => lowStock(db), [db]);
  const voice = useMemo(() => awaitingVoice(db), [db]);
  const top = useMemo(() => bestSellers(db, undefined, undefined, 4), [db]);
  const recent = useMemo(() => db.transactions.filter(t => t.kind === 'sale' || t.kind === 'expense')
    .slice(0, 7), [db]);
  const prevWeek = useMemo(() => series(db, 14).slice(0, 7).reduce((a, d) => a + d.sales, 0), [db]);
  const thisWeek = week.reduce((a, d) => a + d.sales, 0);

  return (
    <>
      <PageHead
        eyebrow="Your business at a glance"
        title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${db.user.name.split(' ')[0]}`}
        subtitle="Everything that happened in your business, in one place."
        actions={<>
          <Link href="/reports" className="btn btn-secondary hide-mobile"><Receipt size={15} /> Reports</Link>
          <Link href="/ledger?new=1" className="btn btn-primary"><Plus size={15} /> Record a sale</Link>
        </>}
      />

      {voice.length > 0 && (
        <Link href="/voice" className="note warn" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, textDecoration: 'none' }}>
          <Mic size={16} />
          <span className="grow"><b>{voice.length} voice {voice.length === 1 ? 'note is' : 'notes are'} waiting for your confirmation.</b> Nothing is added to your books until you approve it.</span>
          <ArrowRight size={15} />
        </Link>
      )}

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Total sales" value={naira(k.sales)} icon={<Wallet size={15} />}
          foot={<><span className={thisWeek >= prevWeek ? 'trend up' : 'trend down'}>{thisWeek >= prevWeek ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {growth(thisWeek, prevWeek)}%</span> vs previous 7 days</>} />
        <Stat label="Money received" value={naira(k.received)} icon={<HandCoins size={15} />} tone="blue"
          foot={<>Cash collected against sales</>} />
        <Stat label="Outstanding debts" value={naira(k.outstanding)} icon={<Users size={15} />} tone="warn"
          foot={<>{debts.length} open {debts.length === 1 ? 'balance' : 'balances'}</>} />
        <Stat label="Expenses" value={naira(k.expenses)} icon={<ShoppingBag size={15} />} tone="danger"
          foot={<>Gross profit {naira(k.grossProfit)}</>} />
      </div>

      <div className="grid grid-side" style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="card-head">
            <div><h2>Sales performance</h2><p>Last 30 days · Naira</p></div>
            <span className="badge ok">{naira(thisWeek)} this week</span>
          </div>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }}
                  interval={6} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }}
                  tickFormatter={v => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <Tooltip formatter={v => naira(Number(v))}
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12, color: 'var(--text)' }} />
                <Area type="monotone" dataKey="sales" stroke="var(--brand)" strokeWidth={2.5} fill="url(#g1)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card pad>
          <div className="card-head"><div><h2>Needs attention</h2><p>Act on these today</p></div></div>
          <div className="stack">
            <Link href="/debts" className="list-row">
              <span className="kpi-icon warn"><HandCoins size={14} /></span>
              <span className="grow"><b className="small">{debts.length} customers owe you</b><span className="cell-sub">{naira(k.outstanding)} outstanding</span></span>
              <ArrowRight size={14} />
            </Link>
            <Link href="/products" className="list-row">
              <span className="kpi-icon danger"><Package size={14} /></span>
              <span className="grow"><b className="small">{low.length} low-stock products</b><span className="cell-sub">{low.slice(0, 2).map(p => p.name).join(', ') || 'All stocked'}</span></span>
              <ArrowRight size={14} />
            </Link>
            <Link href="/voice" className="list-row">
              <span className="kpi-icon blue"><Mic size={14} /></span>
              <span className="grow"><b className="small">{voice.length} voice notes to review</b><span className="cell-sub">Confirm before they hit the ledger</span></span>
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="divider" />
          <div className="small muted">Best sellers</div>
          {top.map(p => (
            <div key={p.name} className="row-between" style={{ marginTop: 8 }}>
              <span className="small truncate">{p.name}</span>
              <span className="small strong">{naira(p.revenue)}</span>
            </div>
          ))}
        </Card>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Card>
          <div className="card-head" style={{ padding: '16px 18px 2px' }}>
            <div><h2>Recent activity</h2><p>Your latest sales and expenses</p></div>
            <Link href="/ledger" className="btn btn-ghost btn-sm">View ledger <ArrowRight size={14} /></Link>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data">
              <thead><tr><th>Reference</th><th>Description</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {recent.map(t => (
                  <tr key={t.id}>
                    <td><b className="mono tiny">{t.id}</b><span className="cell-sub">{t.kind}</span></td>
                    <td className="truncate" style={{ maxWidth: 260 }}>{txDescription(t)}</td>
                    <td>{db.customers.find(c => c.id === t.customerId)?.name ?? (t.kind === 'expense' ? '—' : 'Walk-in')}</td>
                    <td className="small muted">{fmtDate(t.date, db.settings.dateFormat)}</td>
                    <td className="money">{t.kind === 'expense' ? '−' : ''}{naira(t.amount)}</td>
                    <td>{t.kind === 'sale' ? <StatusBadge status={paymentStatus(db, t)} /> : <span className="badge">Expense</span>}</td>
                  </tr>
                ))}
                {!recent.length && <tr><td colSpan={6} className="muted small" style={{ padding: 24 }}>No transactions yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card className="voice-card" pad>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <span className="kpi-icon" style={{ width: 40, height: 40 }}><Mic size={18} /></span>
            <div className="grow">
              <span className="eyebrow">Bookkeeping, made easy</span>
              <h2 style={{ margin: '6px 0 4px' }}>Just say it. We&apos;ll sort the books.</h2>
              <p className="small muted" style={{ margin: '0 0 12px' }}>Record a sale in English or Pidgin — TradeSabi turns it into a ledger entry.</p>
              <Link href="/voice" className="btn btn-primary btn-sm"><Mic size={14} /> Try voice entry</Link>
            </div>
          </div>
        </Card>
        <Card pad>
          <div className="card-head"><div><h2>Quick actions</h2><p>Get things done faster</p></div></div>
          <div className="grid grid-2" style={{ gap: 8 }}>
            <Link href="/ledger?new=1" className="btn btn-secondary"><Plus size={14} /> Record sale</Link>
            <Link href="/expenses?new=1" className="btn btn-secondary"><ShoppingBag size={14} /> Add expense</Link>
            <Link href="/customers" className="btn btn-secondary"><Users size={14} /> Add customer</Link>
            <Link href="/products" className="btn btn-secondary"><Package size={14} /> Add product</Link>
            <Link href="/debts" className="btn btn-secondary"><HandCoins size={14} /> Record payment</Link>
            <Link href="/assistant" className="btn btn-secondary"><Bot size={14} /> Ask assistant</Link>
          </div>
          <div className="note" style={{ marginTop: 12 }}>
            <TrendingUp size={14} /> Demo data — your changes are saved in this browser only.
          </div>
        </Card>
      </div>
    </>
  );
}
