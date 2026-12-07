'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown, ChevronDown, ChevronUp, Download, Eye, HandCoins, Pencil, Plus,
  Receipt, ShoppingBag, Trash2, Users, Wallet, X,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { kpis, paidFor, paymentsFor, paymentStatus, txDescription } from '@/lib/selectors';
import { csv, dayKey, download, fmtDate, inRange, naira, todayISO } from '@/lib/format';
import { Card, Confirm, Empty, Field, Modal, PageHead, Stat, StatusBadge } from '@/components/ui';
import type { Line, PayMethod, Transaction, TxKind } from '@/lib/types';

type SortKey = 'id' | 'date' | 'kind' | 'desc' | 'customer' | 'method' | 'amount' | 'status';
type StatusFilter = 'all' | 'paid' | 'partial' | 'credit';

const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toIso = (d: string) => new Date(`${d}T12:00:00`).toISOString();
const emptyLine = (): Line => ({ description: '', qty: 1, unitPrice: 0 });
const typeLabel = (t: Transaction) => t.kind.charAt(0).toUpperCase() + t.kind.slice(1);
const methodLabel = (m: PayMethod) => m.charAt(0).toUpperCase() + m.slice(1);

export default function LedgerPage() {
  const { db, actions } = useDb();

  const today = dayKey(todayISO());
  const monthStart = today.slice(0, 7) + '-01';
  const k = useMemo(() => kpis(db, monthStart, today), [db, monthStart, today]);

  // filters
  const [search, setSearch] = useState('');
  const [type, setType] = useState<'all' | TxKind>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [customer, setCustomer] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [page, setPage] = useState(1);

  // modals
  const [saleOpen, setSaleOpen] = useState(false);
  const [viewing, setViewing] = useState<Transaction | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  // sale form
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [paidNow, setPaidNow] = useState('0');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [saleDate, setSaleDate] = useState(localDate());
  const [notes, setNotes] = useState('');
  const [saleErr, setSaleErr] = useState('');

  // edit form
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editErr, setEditErr] = useState('');

  const custName = (t: Transaction) =>
    db.customers.find(c => c.id === t.customerId)?.name ?? (t.kind === 'expense' ? '—' : 'Walk-in');
  const statusOf = (t: Transaction) => (t.kind === 'sale' ? paymentStatus(db, t) : t.kind);
  const lineTotal = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const amount = amountOverride !== null ? Number(amountOverride) || 0 : lineTotal;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('q')) setSearch(params.get('q') ?? '');
    if (params.get('new') === '1') setSaleOpen(true);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.transactions.filter(t => {
      if (type !== 'all' && t.kind !== type) return false;
      if (status !== 'all' && !(t.kind === 'sale' && paymentStatus(db, t) === status)) return false;
      if (customer && t.customerId !== customer) return false;
      if ((from || to) && !inRange(t.date, from || undefined, to || undefined)) return false;
      if (q) {
        const hay = `${t.id} ${txDescription(t)} ${custName(t)} ${t.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, search, type, status, customer, from, to]);

  const sorted = useMemo(() => {
    const val = (t: Transaction): string | number => {
      switch (sortKey) {
        case 'id': return t.id;
        case 'date': return t.date;
        case 'kind': return t.kind;
        case 'desc': return txDescription(t);
        case 'customer': return custName(t);
        case 'method': return t.method;
        case 'amount': return t.amount;
        case 'status': return statusOf(t);
      }
    };
    return [...filtered].sort((a, b) => {
      const av = val(a);
      const bv = val(b);
      return (av < bv ? -1 : av > bv ? 1 : 0) * sortDir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sortKey, sortDir, db]);

  const PER = 10;
  const pages = Math.max(1, Math.ceil(sorted.length / PER));
  const safePage = Math.min(page, pages);
  const start = (safePage - 1) * PER;
  const pageRows = sorted.slice(start, start + PER);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(1);
    }
    setPage(1);
  };

  const clearFilters = () => {
    setSearch(''); setType('all'); setStatus('all');
    setFrom(''); setTo(''); setCustomer(''); setPage(1);
  };

  const openSale = () => {
    setCustomerId(''); setLines([emptyLine()]); setAmountOverride(null);
    setPaidNow('0'); setMethod('cash'); setSaleDate(localDate());
    setNotes(''); setSaleErr('');
    setSaleOpen(true);
  };

  const setLine = (i: number, patch: Partial<Line>) => {
    setLines(ls => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
    setAmountOverride(null);
  };

  const pickProduct = (i: number, pid: string) => {
    const p = db.products.find(x => x.id === pid);
    setLines(ls => ls.map((l, idx) => idx === i
      ? { ...l, productId: pid || undefined, description: p ? p.name : l.description, unitPrice: p ? p.price : l.unitPrice }
      : l));
    setAmountOverride(null);
  };

  const saveSale = () => {
    if (!lines.length) { setSaleErr('Add at least one item.'); return; }
    if (lines.some(l => !(l.qty > 0))) { setSaleErr('Every item needs a quantity greater than zero.'); return; }
    if (lines.some(l => l.unitPrice < 0)) { setSaleErr('Unit prices cannot be negative.'); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setSaleErr('Enter an amount greater than zero.'); return; }
    const paid = Number(paidNow) || 0;
    if (paid < 0) { setSaleErr('Amount paid cannot be negative.'); return; }
    if (paid > amount) { setSaleErr('Amount paid cannot be more than the sale amount.'); return; }
    if (!saleDate) { setSaleErr('Choose a date for this sale.'); return; }
    const clean: Line[] = lines.map(l => ({
      productId: l.productId,
      description: l.description.trim() || db.products.find(p => p.id === l.productId)?.name || 'Item',
      qty: l.qty,
      unitPrice: Math.round(l.unitPrice),
    }));
    const id = actions.addSale({
      customerId: customerId || undefined,
      lines: clean,
      amount: Math.round(amount),
      paidNow: Math.round(paid),
      method,
      date: toIso(saleDate),
      notes: notes.trim() || undefined,
    });
    actions.toast(`Sale ${id} recorded`);
    setSaleOpen(false);
  };

  const startEdit = (t: Transaction) => {
    setEditDate(t.date.slice(0, 10));
    setEditAmount(String(t.amount));
    setEditNotes(t.notes ?? '');
    setEditErr('');
    setEditing(t);
  };

  const saveEdit = () => {
    if (!editing) return;
    if (!editDate) { setEditErr('Choose a date.'); return; }
    const amt = Number(editAmount);
    if (!Number.isFinite(amt) || amt < 0) { setEditErr('Enter a valid amount.'); return; }
    actions.updateTransaction(editing.id, {
      date: toIso(editDate),
      amount: Math.round(amt),
      notes: editNotes.trim() || undefined,
    });
    actions.toast('Transaction updated');
    setEditing(null);
  };

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ['Reference', 'Date', 'Type', 'Description', 'Customer', 'Method', 'Amount', 'Status'],
      ...filtered.map(t => [
        t.id, fmtDate(t.date, db.settings.dateFormat), typeLabel(t), txDescription(t),
        custName(t), methodLabel(t.method), t.amount,
        t.kind === 'sale' ? paymentStatus(db, t) : t.kind,
      ]),
    ];
    download(`ledger-${today}.csv`, csv(rows));
    actions.toast('Ledger exported');
  };

  const th = (key: SortKey, label: string) => (
    <th>
      <button onClick={() => toggleSort(key)}>
        {label}
        {sortKey === key
          ? (sortDir === 1 ? <ChevronUp size={12} /> : <ChevronDown size={12} />)
          : <ArrowUpDown size={12} style={{ opacity: 0.4 }} />}
      </button>
    </th>
  );

  const amountCell = (t: Transaction) => {
    if (t.kind === 'expense' || t.kind === 'refund') {
      return <span className="money" style={{ color: 'var(--danger)' }}>−{naira(t.amount)}</span>;
    }
    if (t.kind === 'payment') {
      return <span className="money" style={{ color: 'var(--ok)' }}>+{naira(t.amount)}</span>;
    }
    return <span className="money">{naira(t.amount)}</span>;
  };

  const viewPaid = viewing ? paidFor(db, viewing.id) : 0;

  return (
    <>
      <PageHead
        eyebrow="Every naira, accounted for"
        title="Sales ledger"
        subtitle="All your sales, expenses, payments and refunds in one place."
        actions={<>
          <button className="btn btn-secondary hide-mobile" onClick={exportCsv}><Download size={15} /> Export CSV</button>
          <Link href="/expenses?new=1" className="btn btn-secondary"><ShoppingBag size={15} /> Record expense</Link>
          <button className="btn btn-primary" onClick={openSale}><Plus size={15} /> Record sale</button>
        </>}
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Sales this month" value={naira(k.sales)} icon={<Wallet size={15} />}
          foot={<>Across {db.customers.length} customers</>} />
        <Stat label="Money received" value={naira(k.received)} icon={<HandCoins size={15} />} tone="blue"
          foot={<>Payments collected this month</>} />
        <Stat label="Outstanding" value={naira(k.outstanding)} icon={<Users size={15} />} tone="warn"
          foot={<>Still owed on this month&apos;s sales</>} />
        <Stat label="Expenses" value={naira(k.expenses)} icon={<Receipt size={15} />} tone="danger"
          foot={<>Recorded this month</>} />
      </div>

      <div style={{ marginBottom: 16 }}>
      <Card pad>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end' }}>
          <Field label="Search" style={{ marginBottom: 0 }}>
            <input className="input" placeholder="Reference, description, customer…"
              value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          </Field>
          <Field label="Type" style={{ marginBottom: 0 }}>
            <select className="select" value={type} onChange={e => { setType(e.target.value as 'all' | TxKind); setPage(1); }}>
              <option value="all">All types</option>
              <option value="sale">Sales</option>
              <option value="expense">Expenses</option>
              <option value="payment">Payments</option>
              <option value="refund">Refunds</option>
            </select>
          </Field>
          <Field label="Status (sales)" style={{ marginBottom: 0 }}>
            <select className="select" value={status} onChange={e => { setStatus(e.target.value as StatusFilter); setPage(1); }}>
              <option value="all">All statuses</option>
              <option value="paid">Paid</option>
              <option value="partial">Part-paid</option>
              <option value="credit">Credit</option>
            </select>
          </Field>
          <Field label="From" style={{ marginBottom: 0 }}>
            <input type="date" className="input" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} />
          </Field>
          <Field label="To" style={{ marginBottom: 0 }}>
            <input type="date" className="input" value={to} onChange={e => { setTo(e.target.value); setPage(1); }} />
          </Field>
          <Field label="Customer" style={{ marginBottom: 0 }}>
            <select className="select" value={customer} onChange={e => { setCustomer(e.target.value); setPage(1); }}>
              <option value="">All customers</option>
              {db.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <button className="btn btn-ghost" onClick={clearFilters}><X size={14} /> Clear</button>
        </div>
      </Card>
      </div>

      <Card>
        <div className="card-head">
          <div><h2>Transactions</h2><p>{sorted.length} matching {sorted.length === 1 ? 'entry' : 'entries'}</p></div>
          <span className="badge">{naira(k.received)} received</span>
        </div>

        {sorted.length === 0 ? (
          <Empty icon={<Receipt size={20} />} title="No transactions found"
            body="Try widening your filters, or record a new sale to get started."
            action={<button className="btn btn-primary btn-sm" onClick={openSale}><Plus size={14} /> Record sale</button>} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    {th('id', 'Reference')}
                    {th('date', 'Date')}
                    {th('kind', 'Type')}
                    {th('desc', 'Description')}
                    {th('customer', 'Customer')}
                    {th('method', 'Method')}
                    {th('amount', 'Amount')}
                    {th('status', 'Status')}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(t => (
                    <tr key={t.id}>
                      <td><b className="mono tiny">{t.id}</b></td>
                      <td className="small muted">{fmtDate(t.date, db.settings.dateFormat)}</td>
                      <td>
                        {t.kind === 'sale' ? <span className="badge info">Sale</span>
                          : t.kind === 'expense' ? <span className="badge">Expense</span>
                            : t.kind === 'payment' ? <span className="badge ok">Payment</span>
                              : <span className="badge warn">Refund</span>}
                      </td>
                      <td className="truncate" style={{ maxWidth: 240 }}>{txDescription(t)}</td>
                      <td>{custName(t)}</td>
                      <td className="small muted">{methodLabel(t.method)}</td>
                      <td>{amountCell(t)}</td>
                      <td>
                        {t.kind === 'sale' ? <StatusBadge status={paymentStatus(db, t)} />
                          : <span className="badge">{typeLabel(t)}</span>}
                      </td>
                      <td>
                        <div className="row" style={{ gap: 2 }}>
                          <button className="btn btn-ghost btn-sm btn-icon" title="View" aria-label={`View ${t.id}`}
                            onClick={() => setViewing(t)}><Eye size={14} /></button>
                          <button className="btn btn-ghost btn-sm btn-icon" title="Edit" aria-label={`Edit ${t.id}`}
                            onClick={() => startEdit(t)}><Pencil size={14} /></button>
                          <button className="btn btn-ghost btn-sm btn-icon" title="Delete" aria-label={`Delete ${t.id}`}
                            onClick={() => setDeleting(t)}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row-between" style={{ padding: '12px 18px', borderTop: '1px solid var(--border)' }}>
              <span className="small muted">Showing {start + 1}–{Math.min(start + PER, sorted.length)} of {sorted.length}</span>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn btn-secondary btn-sm" disabled={safePage <= 1}
                  onClick={() => setPage(safePage - 1)}>Prev</button>
                <button className="btn btn-secondary btn-sm" disabled={safePage >= pages}
                  onClick={() => setPage(safePage + 1)}>Next</button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* View */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title="Transaction details" wide
        subtitle={viewing ? `${typeLabel(viewing)} · ${viewing.id}` : undefined}
        footer={<button className="btn btn-secondary" onClick={() => setViewing(null)}>Close</button>}>
        {viewing && (
          <div className="stack">
            <div className="grid grid-2">
              <div><span className="label">Date</span><div>{fmtDate(viewing.date, db.settings.dateFormat)}</div></div>
              <div><span className="label">Customer</span><div>{custName(viewing)}</div></div>
              <div><span className="label">Method</span><div>{methodLabel(viewing.method)}</div></div>
              <div><span className="label">Status</span><div>
                {viewing.kind === 'sale' ? <StatusBadge status={paymentStatus(db, viewing)} /> : <span className="badge">{typeLabel(viewing)}</span>}
              </div></div>
            </div>
            {viewing.lines.length > 0 && (
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead>
                  <tbody>
                    {viewing.lines.map((l, i) => (
                      <tr key={i}>
                        <td>{l.description}</td>
                        <td>{l.qty}</td>
                        <td>{naira(l.unitPrice)}</td>
                        <td className="money">{naira(l.qty * l.unitPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="row-between">
              <span className="muted small">Amount</span>
              <span className="money">{naira(viewing.amount)}</span>
            </div>
            {viewing.kind === 'sale' && (
              <>
                <div className="divider" style={{ margin: 0 }} />
                <div className="row-between small">
                  <span className="muted">Paid so far</span><span className="strong">{naira(viewPaid)}</span>
                </div>
                <div className="row-between small">
                  <span className="muted">Running balance</span>
                  <span className="strong" style={{ color: viewPaid >= viewing.amount ? 'var(--ok)' : 'var(--danger)' }}>
                    {naira(Math.max(0, viewing.amount - viewPaid))}
                  </span>
                </div>
                <div className="progress">
                  <span style={{ width: `${viewing.amount > 0 ? Math.min(100, Math.round((viewPaid / viewing.amount) * 100)) : 100}%` }} />
                </div>
                <div>
                  <span className="label">Payment history</span>
                  {paymentsFor(db, viewing.id).length === 0 ? (
                    <p className="small muted" style={{ margin: '6px 0 0' }}>No payments recorded yet.</p>
                  ) : (
                    <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                      {paymentsFor(db, viewing.id).map(p => (
                        <div key={p.id} className="row-between small">
                          <span>{fmtDate(p.date, db.settings.dateFormat)} · {methodLabel(p.method)} <span className="mono tiny muted">{p.id}</span></span>
                          <span className="money">{naira(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            {viewing.notes && <div className="note">{viewing.notes}</div>}
          </div>
        )}
      </Modal>

      {/* Edit */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit transaction"
        subtitle={editing ? editing.id : undefined}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={saveEdit}>Save changes</button>
        </>}>
        <div className="grid grid-2">
          <Field label="Date">
            <input type="date" className="input" value={editDate} onChange={e => setEditDate(e.target.value)} />
          </Field>
          <Field label="Amount (₦)">
            <input type="number" min={0} className="input" value={editAmount} onChange={e => setEditAmount(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea className="textarea" value={editNotes} onChange={e => setEditNotes(e.target.value)}
            placeholder="Optional note for this entry" />
        </Field>
        {editErr && <p className="error" role="alert">{editErr}</p>}
      </Modal>

      {/* Delete */}
      <Confirm open={!!deleting} onClose={() => setDeleting(null)} danger
        title={`Delete ${deleting?.id ?? 'transaction'}?`}
        body={deleting?.kind === 'sale'
          ? 'This sale and every payment recorded against it will be removed. This cannot be undone.'
          : 'This entry will be permanently removed from your ledger. This cannot be undone.'}
        confirmLabel="Delete"
        onConfirm={() => {
          if (!deleting) return;
          actions.deleteTransaction(deleting.id);
          actions.toast(`${deleting.id} deleted`);
        }} />

      {/* Record sale */}
      <Modal open={saleOpen} onClose={() => setSaleOpen(false)} title="Record a sale" wide
        subtitle="Add what was sold, how much was paid, and to whom."
        footer={<>
          <button className="btn btn-secondary" onClick={() => setSaleOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={saveSale}>Save sale</button>
        </>}>
        <div className="grid grid-2">
          <Field label="Customer">
            <select className="select" value={customerId} onChange={e => setCustomerId(e.target.value)}>
              <option value="">Walk-in / no customer</option>
              {db.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" className="input" value={saleDate} onChange={e => setSaleDate(e.target.value)} />
          </Field>
        </div>

        <div className="row-between" style={{ marginBottom: 6 }}>
          <span className="label">Items</span>
          <button className="btn btn-secondary btn-sm" onClick={() => { setLines(ls => [...ls, emptyLine()]); setAmountOverride(null); }}>
            <Plus size={13} /> Add line
          </button>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          {lines.map((l, i) => (
            <div key={i} className="grid" style={{ gridTemplateColumns: '1.5fr 1.3fr 64px 110px 32px', gap: 6 }}>
              <select className="select" aria-label={`Product for line ${i + 1}`} value={l.productId ?? ''}
                onChange={e => pickProduct(i, e.target.value)}>
                <option value="">No product</option>
                {db.products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" aria-label={`Description for line ${i + 1}`} placeholder="Description"
                value={l.description} onChange={e => setLine(i, { description: e.target.value })} />
              <input className="input" aria-label={`Quantity for line ${i + 1}`} type="number" min={1} placeholder="Qty"
                value={l.qty} onChange={e => setLine(i, { qty: Number(e.target.value) })} />
              <input className="input" aria-label={`Unit price for line ${i + 1}`} type="number" min={0} placeholder="Unit price"
                value={l.unitPrice} onChange={e => setLine(i, { unitPrice: Number(e.target.value) })} />
              <button className="btn btn-ghost btn-sm btn-icon" aria-label={`Remove line ${i + 1}`}
                disabled={lines.length === 1}
                onClick={() => { setLines(ls => ls.filter((_, idx) => idx !== i)); setAmountOverride(null); }}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="divider" />
        <div className="grid grid-3">
          <Field label="Amount (₦)" hint="Auto-calculated from items">
            <input type="number" min={0} className="input" value={amountOverride ?? String(lineTotal)}
              onChange={e => setAmountOverride(e.target.value)} />
          </Field>
          <Field label="Amount paid now (₦)">
            <input type="number" min={0} className="input" value={paidNow}
              onChange={e => setPaidNow(e.target.value)} />
          </Field>
          <Field label="Method">
            <select className="select" value={method} onChange={e => setMethod(e.target.value as PayMethod)}>
              <option value="cash">Cash</option>
              <option value="transfer">Transfer</option>
              <option value="pos">POS</option>
              <option value="credit">Credit</option>
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea className="textarea" value={notes} onChange={e => setNotes(e.target.value)}
            placeholder="Optional note, e.g. delivery details" />
        </Field>
        <div className="row-between small muted">
          <span>Balance after this sale</span>
          <span className="strong">{naira(Math.max(0, amount - (Number(paidNow) || 0)))}</span>
        </div>
        {saleErr && <p className="error" role="alert" style={{ marginBottom: 0 }}>{saleErr}</p>}
      </Modal>
    </>
  );
}
