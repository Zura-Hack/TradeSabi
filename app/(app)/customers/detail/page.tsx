'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { ArrowLeft, HandCoins, Pencil, Phone, Receipt, Users, Wallet } from 'lucide-react';
import { useDb } from '@/lib/store';
import { balanceFor, customerStats, paidFor, paymentStatus, txDescription } from '@/lib/selectors';
import { fmtDate, naira, pct } from '@/lib/format';
import { Card, Empty, Field, Modal, PageHead, Stat, StatusBadge } from '@/components/ui';
import type { PayMethod } from '@/lib/types';

type Tab = 'transactions' | 'payments' | 'debts';
type EditForm = { name: string; phone: string; notes: string };
type PaymentForm = { saleId: string; amount: string; method: PayMethod; date: string; notes: string };

const METHODS: PayMethod[] = ['cash', 'transfer', 'pos'];

export default function CustomerDetailPage() {
  const { db, actions } = useDb();
  // query param instead of a dynamic segment so the app can be statically exported
  const [id, setId] = useState<string | null>(null);
  useEffect(() => setId(new URLSearchParams(window.location.search).get('id')), []);

  const [tab, setTab] = useState<Tab>('transactions');
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<EditForm>({ name: '', phone: '', notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pay, setPay] = useState<PaymentForm | null>(null);
  const [payError, setPayError] = useState('');

  const customer = db.customers.find(c => c.id === id) ?? null;
  const stats = customer ? customerStats(db, customer.id) : null;

  if (id === null) {
    return <Card><div className="skeleton" style={{ height: 120 }} /></Card>;
  }

  if (!customer || !stats) {
    return (
      <>
        <PageHead eyebrow="Customers" title="Customer not found" subtitle="This customer may have been deleted." />
        <Card>
          <Empty
            icon={<Users size={20} />}
            title="We could not find this customer"
            body="They may have been removed. Go back to your customer list to keep browsing."
            action={<Link href="/customers" className="btn btn-primary"><ArrowLeft size={14} /> Back to customers</Link>}
          />
        </Card>
      </>
    );
  }

  const saleIds = new Set(stats.sales.map(s => s.id));
  const payments = db.transactions.filter(t => t.kind === 'payment' && t.saleId && saleIds.has(t.saleId));
  const openDebts = stats.sales
    .map(sale => ({ sale, balance: balanceFor(db, sale.id) }))
    .filter(d => d.balance > 0);
  const paidPercent = pct(stats.paid, stats.purchases);
  const initial = customer.name.charAt(0).toUpperCase();

  function openEdit() {
    if (!customer) return;
    setForm({ name: customer.name, phone: customer.phone, notes: customer.notes ?? '' });
    setErrors({});
    setEditOpen(true);
  }

  function setField(k: keyof EditForm) {
    return (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function submitEdit(e: FormEvent) {
    e.preventDefault();
    if (!customer) return;
    const name = form.name.trim();
    const phone = form.phone.trim();
    const next: Record<string, string> = {};
    if (!name) next.name = 'Customer name is required';
    if (!phone) next.phone = 'Phone number is required';
    else if (!/^[0-9+\-\s()]{7,}$/.test(phone)) next.phone = 'Enter a valid phone number (at least 7 digits)';
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    actions.saveCustomer({ id: customer.id, name, phone, notes: form.notes.trim() || undefined });
    actions.toast('Customer updated');
    setEditOpen(false);
  }

  function openPay(saleId: string) {
    const balance = balanceFor(db, saleId);
    setPayError('');
    setPay({
      saleId,
      amount: String(balance),
      method: 'cash',
      date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
  }

  function submitPay(e: FormEvent) {
    e.preventDefault();
    if (!pay) return;
    const balance = balanceFor(db, pay.saleId);
    const amount = Number(pay.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayError('Enter an amount greater than zero');
      return;
    }
    if (amount > balance) {
      setPayError(`Amount cannot be more than the ${naira(balance)} balance`);
      return;
    }
    actions.addPayment({
      saleId: pay.saleId,
      amount: Math.round(amount),
      method: pay.method,
      date: pay.date,
      notes: pay.notes.trim() || undefined,
    });
    actions.toast('Payment recorded');
    setPay(null);
  }

  const payBalance = pay ? balanceFor(db, pay.saleId) : 0;

  return (
    <>
      <Link href="/customers" className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
        <ArrowLeft size={14} /> Back to customers
      </Link>

      <div style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="row wrap" style={{ alignItems: 'flex-start', gap: 14 }}>
            <span className="avatar round" style={{ width: 48, height: 48, fontSize: 18 }}>{initial}</span>
            <div className="grow">
              <span className="eyebrow">Customer</span>
              <h1 style={{ fontSize: 22 }}>{customer.name}</h1>
              <div className="row small muted" style={{ gap: 6, marginTop: 4 }}>
                <Phone size={13} /> {customer.phone}
              </div>
              {customer.notes && (
                <p className="small" style={{ margin: '8px 0 0', color: 'var(--text-2)' }}>{customer.notes}</p>
              )}
            </div>
            <div className="actions">
              <button className="btn btn-secondary" onClick={openEdit}><Pencil size={14} /> Edit</button>
              {stats.balance > 0 && openDebts[0] && (
                <button className="btn btn-primary" onClick={() => openPay(openDebts[0].sale.id)}>
                  <HandCoins size={14} /> Record payment
                </button>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-3" style={{ marginBottom: 16 }}>
        <Stat label="Total purchases" value={naira(stats.purchases)} icon={<Receipt size={15} />}
          foot={<>{stats.count} {stats.count === 1 ? 'transaction' : 'transactions'}</>} />
        <Stat label="Total paid" value={naira(stats.paid)} icon={<Wallet size={15} />} tone="blue"
          foot={<>{paidPercent}% of purchases</>} />
        <Stat label="Outstanding balance" value={naira(stats.balance)} icon={<HandCoins size={15} />} tone={stats.balance > 0 ? 'danger' : ''}
          foot={<>{openDebts.length} open {openDebts.length === 1 ? 'sale' : 'sales'}</>} />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="small strong">Payment progress</span>
            <span className="small muted">{paidPercent}% paid</span>
          </div>
          <div className="progress"><span style={{ width: `${Math.min(100, paidPercent)}%` }} /></div>
          <div className="row-between" style={{ marginTop: 6 }}>
            <span className="tiny muted">{naira(stats.paid)} paid</span>
            <span className="tiny muted">{naira(stats.purchases)} total purchases</span>
          </div>
        </Card>
      </div>

      <div className="tabs" role="tablist">
        <button className={`tab ${tab === 'transactions' ? 'active' : ''}`} onClick={() => setTab('transactions')} role="tab" aria-selected={tab === 'transactions'}>
          Transactions ({stats.sales.length})
        </button>
        <button className={`tab ${tab === 'payments' ? 'active' : ''}`} onClick={() => setTab('payments')} role="tab" aria-selected={tab === 'payments'}>
          Payments ({payments.length})
        </button>
        <button className={`tab ${tab === 'debts' ? 'active' : ''}`} onClick={() => setTab('debts')} role="tab" aria-selected={tab === 'debts'}>
          Debts ({openDebts.length})
        </button>
      </div>

      {tab === 'transactions' && (
        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>Date</th><th>Reference</th><th>Description</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th></tr>
              </thead>
              <tbody>
                {stats.sales.map(t => {
                  const paid = paidFor(db, t.id);
                  const balance = balanceFor(db, t.id);
                  return (
                    <tr key={t.id}>
                      <td className="small muted">{fmtDate(t.date, db.settings.dateFormat)}</td>
                      <td><b className="mono tiny">{t.id}</b></td>
                      <td className="truncate" style={{ maxWidth: 240 }}>{txDescription(t)}</td>
                      <td className="money">{naira(t.amount)}</td>
                      <td className="money">{naira(paid)}</td>
                      <td className="money" style={balance > 0 ? { color: 'var(--danger)' } : undefined}>{naira(balance)}</td>
                      <td><StatusBadge status={paymentStatus(db, t)} /></td>
                    </tr>
                  );
                })}
                {!stats.sales.length && <tr><td colSpan={7} className="muted small" style={{ padding: 24 }}>No sales to this customer yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'payments' && (
        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>Date</th><th>Reference</th><th>For sale</th><th>Method</th><th>Amount</th><th>Note</th></tr>
              </thead>
              <tbody>
                {payments.map(t => (
                  <tr key={t.id}>
                    <td className="small muted">{fmtDate(t.date, db.settings.dateFormat)}</td>
                    <td><b className="mono tiny">{t.id}</b></td>
                    <td className="mono tiny">{t.saleId ?? '—'}</td>
                    <td><span className="badge">{t.method}</span></td>
                    <td className="money">{naira(t.amount)}</td>
                    <td className="small muted truncate" style={{ maxWidth: 220 }}>{t.notes || '—'}</td>
                  </tr>
                ))}
                {!payments.length && <tr><td colSpan={6} className="muted small" style={{ padding: 24 }}>No payments recorded for this customer yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'debts' && (
        <Card>
          {openDebts.length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr><th>Date</th><th>Sale</th><th>Amount</th><th>Paid</th><th>Balance</th><th></th></tr>
                </thead>
                <tbody>
                  {openDebts.map(({ sale, balance }) => (
                    <tr key={sale.id}>
                      <td className="small muted">{fmtDate(sale.date, db.settings.dateFormat)}</td>
                      <td><b className="mono tiny">{sale.id}</b></td>
                      <td className="money">{naira(sale.amount)}</td>
                      <td className="money">{naira(paidFor(db, sale.id))}</td>
                      <td className="money" style={{ color: 'var(--danger)' }}>{naira(balance)}</td>
                      <td>
                        <button className="btn btn-secondary btn-sm" onClick={() => openPay(sale.id)}>
                          <HandCoins size={13} /> Record payment
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              icon={<HandCoins size={20} />}
              title="No open debts"
              body="This customer has settled every purchase. Nothing to collect."
            />
          )}
        </Card>
      )}

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit customer"
        subtitle={customer.name}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setEditOpen(false)}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="edit-customer-form">Save changes</button>
        </>}
      >
        <form id="edit-customer-form" onSubmit={submitEdit}>
          <Field label="Full name" error={errors.name}>
            <input className="input" value={form.name} onChange={setField('name')} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Phone number" error={errors.phone}>
            <input className="input" type="tel" value={form.phone} onChange={setField('phone')} aria-invalid={!!errors.phone} />
          </Field>
          <Field label="Notes (optional)">
            <textarea className="textarea" value={form.notes} onChange={setField('notes')} placeholder="Address, preferences, anything useful" />
          </Field>
        </form>
      </Modal>

      <Modal
        open={!!pay}
        onClose={() => setPay(null)}
        title="Record payment"
        subtitle={pay ? `Against sale ${pay.saleId} · balance ${naira(payBalance)}` : ''}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setPay(null)}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="pay-form">Record payment</button>
        </>}
      >
        {pay && (
          <form id="pay-form" onSubmit={submitPay}>
            <Field label="Amount (₦)" error={payError} hint={`Outstanding balance: ${naira(payBalance)}`}>
              <input className="input" type="number" min="1" max={payBalance} value={pay.amount}
                onChange={e => { setPay(p => p ? { ...p, amount: e.target.value } : p); setPayError(''); }}
                aria-invalid={!!payError} />
            </Field>
            <div className="form-grid">
              <Field label="Method">
                <select className="select" value={pay.method}
                  onChange={e => setPay(p => p ? { ...p, method: e.target.value as PayMethod } : p)}>
                  {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Date">
                <input className="input" type="date" value={pay.date}
                  onChange={e => setPay(p => p ? { ...p, date: e.target.value } : p)} />
              </Field>
            </div>
            <Field label="Note (optional)">
              <input className="input" value={pay.notes}
                onChange={e => setPay(p => p ? { ...p, notes: e.target.value } : p)}
                placeholder="e.g. Part payment" />
            </Field>
          </form>
        )}
      </Modal>
    </>
  );
}
