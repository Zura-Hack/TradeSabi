'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, HandCoins, Users, Wallet } from 'lucide-react';
import { useDb } from '@/lib/store';
import { debits, paidFor, paymentsFor, sales } from '@/lib/selectors';
import { dayKey, daysAgo, fmtDate, inRange, naira, todayISO } from '@/lib/format';
import { Card, Empty, Field, Modal, PageHead, Stat, StatusBadge } from '@/components/ui';
import type { PayMethod, Transaction } from '@/lib/types';

type DebtRow = {
  sale: Transaction;
  customerName: string;
  customerId?: string;
  paid: number;
  balance: number;
  ageDays: number;
  overdue: boolean;
};
type Tab = 'open' | 'overdue' | 'settled';

const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toIso = (d: string) => new Date(`${d}T12:00:00`).toISOString();

export default function DebtsPage() {
  const { db, actions } = useDb();

  const today = dayKey(todayISO());
  const monthStart = today.slice(0, 7) + '-01';
  const all = useMemo(() => debits(db), [db]);
  const overdue = useMemo(() => all.filter(d => d.overdue), [all]);

  const settled = useMemo<DebtRow[]>(() => {
    const cutoff = daysAgo(30).slice(0, 10);
    return sales(db)
      .filter(s => s.amount > 0 && inRange(s.date, cutoff) && paidFor(db, s.id) >= s.amount)
      .map(s => {
        const paid = paidFor(db, s.id);
        return {
          sale: s,
          customerName: db.customers.find(c => c.id === s.customerId)?.name ?? 'Walk-in',
          customerId: s.customerId,
          paid,
          balance: Math.max(0, s.amount - paid),
          ageDays: Math.round((Date.now() - new Date(s.date).getTime()) / 86400000),
          overdue: false,
        };
      })
      .sort((a, b) => b.sale.date.localeCompare(a.sale.date));
  }, [db]);

  const collected = useMemo(
    () => db.transactions
      .filter(t => t.kind === 'payment' && inRange(t.date, monthStart, today))
      .reduce((a, t) => a + t.amount, 0),
    [db, monthStart, today],
  );

  const [tab, setTab] = useState<Tab>('open');
  const [paying, setPaying] = useState<DebtRow | null>(null);
  const [history, setHistory] = useState<DebtRow | null>(null);

  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PayMethod>('cash');
  const [payDate, setPayDate] = useState(localDate());
  const [payNotes, setPayNotes] = useState('');
  const [payErr, setPayErr] = useState('');

  const totalOutstanding = all.reduce((a, d) => a + d.balance, 0);
  const overdueAmount = overdue.reduce((a, d) => a + d.balance, 0);
  const debtorCount = new Set(all.map(d => d.customerId ?? 'walk-in')).size;

  const debtors = useMemo(() => {
    const map = new Map<string, { id?: string; name: string; phone: string; total: number; oldest: number }>();
    all.forEach(d => {
      const key = d.customerId ?? 'walk-in';
      const current = map.get(key) ?? {
        id: d.customerId,
        name: d.customerName,
        phone: db.customers.find(c => c.id === d.customerId)?.phone ?? '—',
        total: 0,
        oldest: 0,
      };
      current.total += d.balance;
      current.oldest = Math.max(current.oldest, d.ageDays);
      map.set(key, current);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [all, db]);

  const rows = tab === 'open' ? all : tab === 'overdue' ? overdue : settled;

  const openPayment = (d: DebtRow) => {
    setPayAmount(String(d.balance));
    setPayMethod('cash');
    setPayDate(localDate());
    setPayNotes('');
    setPayErr('');
    setPaying(d);
  };

  const savePayment = () => {
    if (!paying) return;
    const amt = Math.round(Number(payAmount));
    if (!Number.isFinite(amt) || amt <= 0) { setPayErr('Enter an amount greater than zero.'); return; }
    if (amt > paying.balance) { setPayErr('Payment cannot be more than the remaining balance.'); return; }
    if (!payDate) { setPayErr('Choose a payment date.'); return; }
    actions.addPayment({
      saleId: paying.sale.id,
      amount: amt,
      method: payMethod,
      date: toIso(payDate),
      notes: payNotes.trim() || undefined,
    });
    actions.toast(`Payment of ${naira(amt)} recorded`);
    setPaying(null);
  };

  const historyPayments = history ? paymentsFor(db, history.sale.id) : [];
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'open', label: 'Open debts', count: all.length },
    { key: 'overdue', label: 'Overdue', count: overdue.length },
    { key: 'settled', label: 'Settled', count: settled.length },
  ];

  const empty = tab === 'open'
    ? { title: 'No open debts', body: 'Every sale is fully paid. Record a credit sale and it will show up here.' }
    : tab === 'overdue'
      ? { title: 'Nothing overdue', body: 'No balances are more than 14 days old. Keep it up.' }
      : { title: 'No settled sales yet', body: 'Sales that are fully paid within the last 30 days will appear here.' };

  return (
    <>
      <PageHead
        eyebrow="Who owes you, and how much"
        title="Debts & payments"
        subtitle="Track outstanding balances, chase overdue customers and record payments."
        actions={<Link href="/ledger?new=1" className="btn btn-primary"><HandCoins size={15} /> Record sale</Link>}
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Total outstanding" value={naira(totalOutstanding)} icon={<HandCoins size={15} />} tone="warn"
          foot={<>Across {all.length} open {all.length === 1 ? 'balance' : 'balances'}</>} />
        <Stat label="Debtors" value={String(debtorCount)} icon={<Users size={15} />}
          foot={<>{debtorCount === 1 ? 'Customer' : 'Customers'} with an open balance</>} />
        <Stat label="Overdue" value={naira(overdueAmount)} icon={<AlertTriangle size={15} />} tone="danger"
          foot={<>{overdue.length} {overdue.length === 1 ? 'balance is' : 'balances are'} over 14 days</>} />
        <Stat label="Collected this month" value={naira(collected)} icon={<Wallet size={15} />} tone="blue"
          foot={<>Payments received this month</>} />
      </div>

      <div style={{ marginBottom: 16 }}>
      <Card>
        <div style={{ padding: '16px 18px 0' }}>
          <div className="tabs">
            {tabs.map(t => (
              <button key={t.key} className={`tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
                {t.label} <span className="badge" style={{ marginLeft: 4 }}>{t.count}</span>
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <Empty icon={<CheckCircle2 size={20} />} title={empty.title} body={empty.body} />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Reference</th>
                  <th>Date</th>
                  <th>Sale amount</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Age</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(d => (
                  <tr key={d.sale.id}>
                    <td><b>{d.customerName}</b></td>
                    <td><b className="mono tiny">{d.sale.id}</b></td>
                    <td className="small muted">{fmtDate(d.sale.date, db.settings.dateFormat)}</td>
                    <td className="money">{naira(d.sale.amount)}</td>
                    <td className="money" style={{ color: 'var(--ok)' }}>{naira(d.paid)}</td>
                    <td className="money" style={{ color: d.balance > 0 ? 'var(--danger)' : 'var(--ok)' }}>{naira(d.balance)}</td>
                    <td className="small muted">{d.ageDays}d</td>
                    <td>
                      {tab === 'settled' ? <StatusBadge status="paid" />
                        : d.overdue ? <span className="badge danger">Overdue</span>
                          : d.paid > 0 ? <span className="badge warn">Part-paid</span>
                            : <span className="badge danger">Credit</span>}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 4 }}>
                        {tab !== 'settled' && (
                          <button className="btn btn-primary btn-sm" onClick={() => openPayment(d)}>
                            <HandCoins size={13} /> Record payment
                          </button>
                        )}
                        <button className="btn btn-ghost btn-sm btn-icon" title="View history"
                          aria-label={`Payment history for ${d.sale.id}`} onClick={() => setHistory(d)}>
                          <Eye size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </div>

      <Card>
        <div className="card-head">
          <div><h2>Debtors summary</h2><p>Outstanding balance per customer</p></div>
          <span className="badge warn">{naira(totalOutstanding)} owed</span>
        </div>
        {debtors.length === 0 ? (
          <Empty icon={<Users size={20} />} title="No debtors" body="When customers buy on credit, their balances will be grouped here." />
        ) : (
          <div>
            {debtors.map(d => {
              const inner = (
                <>
                  <span className="avatar round">{d.name.slice(0, 2).toUpperCase()}</span>
                  <span className="grow">
                    <b className="small">{d.name}</b>
                    <span className="cell-sub">{d.phone} · oldest {d.oldest}d</span>
                  </span>
                  <span className="money">{naira(d.total)}</span>
                </>
              );
              return d.id
                ? <Link key={d.id} href={`/customers/detail?id=${d.id}`} className="list-row" style={{ color: 'inherit' }}>{inner}</Link>
                : <div key="walk-in" className="list-row">{inner}</div>;
            })}
          </div>
        )}
      </Card>

      {/* Record payment */}
      <Modal open={!!paying} onClose={() => setPaying(null)} title="Record a payment"
        subtitle={paying ? `${paying.customerName} · ${paying.sale.id}` : undefined}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setPaying(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={savePayment}>Record payment</button>
        </>}>
        {paying && (
          <>
            <div className="grid grid-2" style={{ marginBottom: 14 }}>
              <div><span className="label">Sale amount</span><div className="money">{naira(paying.sale.amount)}</div></div>
              <div><span className="label">Already paid</span><div className="money">{naira(paying.paid)}</div></div>
              <div><span className="label">Remaining balance</span>
                <div className="money" style={{ color: 'var(--danger)' }}>{naira(paying.balance)}</div></div>
              <div><span className="label">Sale date</span><div>{fmtDate(paying.sale.date, db.settings.dateFormat)}</div></div>
            </div>
            <div className="grid grid-2">
              <Field label="Amount (₦)" hint={`Balance: ${naira(paying.balance)}`}>
                <input type="number" min={1} className="input" value={payAmount}
                  onChange={e => setPayAmount(e.target.value)} />
              </Field>
              <Field label="Method">
                <select className="select" value={payMethod} onChange={e => setPayMethod(e.target.value as PayMethod)}>
                  <option value="cash">Cash</option>
                  <option value="transfer">Transfer</option>
                  <option value="pos">POS</option>
                </select>
              </Field>
            </div>
            <Field label="Date">
              <input type="date" className="input" value={payDate} onChange={e => setPayDate(e.target.value)} />
            </Field>
            <Field label="Notes">
              <textarea className="textarea" value={payNotes} onChange={e => setPayNotes(e.target.value)}
                placeholder="Optional note for this payment" />
            </Field>
            {payErr && <p className="error" role="alert" style={{ marginBottom: 0 }}>{payErr}</p>}
          </>
        )}
      </Modal>

      {/* Payment history */}
      <Modal open={!!history} onClose={() => setHistory(null)} title="Payment history"
        subtitle={history ? `${history.customerName} · ${history.sale.id}` : undefined}
        footer={<button className="btn btn-secondary" onClick={() => setHistory(null)}>Close</button>}>
        {history && (
          <div className="stack">
            <div className="row-between small">
              <span className="muted">Paid {naira(history.paid)} of {naira(history.sale.amount)}</span>
              <span className="strong">{naira(Math.max(0, history.sale.amount - history.paid))} left</span>
            </div>
            <div className="progress">
              <span style={{ width: `${history.sale.amount > 0 ? Math.min(100, Math.round((history.paid / history.sale.amount) * 100)) : 100}%` }} />
            </div>
            {historyPayments.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No payments recorded yet.</p>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                {historyPayments.map(p => (
                  <div key={p.id} className="row-between">
                    <div>
                      <b className="small">{fmtDate(p.date, db.settings.dateFormat)}</b>
                      <span className="cell-sub">{p.method.charAt(0).toUpperCase() + p.method.slice(1)} · <span className="mono tiny">{p.id}</span></span>
                    </div>
                    <span className="money">{naira(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
            {history.sale.notes && <div className="note">{history.sale.notes}</div>}
          </div>
        )}
      </Modal>
    </>
  );
}
