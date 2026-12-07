'use client';
import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Pencil, Plus, Receipt, Search, ShoppingBag, Tag, Trash2, TrendingDown } from 'lucide-react';
import { useDb } from '@/lib/store';
import { expenses, monthlyExpenseSplit } from '@/lib/selectors';
import type { PayMethod, Transaction } from '@/lib/types';
import { csv, download, fmtDate, inRange, naira, todayISO } from '@/lib/format';
import { Card, Confirm, Empty, Field, Modal, PageHead, Stat } from '@/components/ui';

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', transfer: 'Transfer', pos: 'POS', credit: 'Credit' };
const todayKey = () => todayISO().slice(0, 10);

type Form = {
  description: string;
  amount: string;
  categoryId: string;
  supplierId: string;
  method: PayMethod;
  date: string;
  notes: string;
};

const emptyForm = (categories: { id: string }[]): Form => ({
  description: '', amount: '', categoryId: categories[0]?.id ?? '', supplierId: '',
  method: 'cash', date: todayKey(), notes: '',
});

export default function ExpensesPage() {
  const { db, actions } = useDb();
  const cats = db.expenseCategories;

  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(() => emptyForm(cats));
  const [errors, setErrors] = useState<{ description?: string; amount?: string }>({});
  const [del, setDel] = useState<Transaction | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') === '1') openNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = useMemo(() => expenses(db), [db]);

  const stats = useMemo(() => {
    const now = new Date();
    const tm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lmDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lm = `${lmDate.getFullYear()}-${String(lmDate.getMonth() + 1).padStart(2, '0')}`;
    const sum = (month: string) => all.filter(t => t.date.slice(0, 7) === month).reduce((a, t) => a + t.amount, 0);
    const split = monthlyExpenseSplit(db);
    return { thisMonth: sum(tm), lastMonth: sum(lm), count: all.length, top: split[0] };
  }, [db, all]);

  const monthly = useMemo(() => {
    const now = new Date();
    const buckets = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('en-NG', { month: 'short' }),
        total: 0,
      };
    });
    const index = new Map(buckets.map(b => [b.key, b]));
    all.forEach(t => {
      const b = index.get(t.date.slice(0, 7));
      if (b) b.total += t.amount;
    });
    return buckets;
  }, [all]);

  const split = useMemo(() => {
    const rows = monthlyExpenseSplit(db);
    const total = rows.reduce((a, r) => a + r.value, 0);
    return { rows, total };
  }, [db]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter(t => {
        if (cat && t.categoryId !== cat) return false;
        if (!inRange(t.date, from || undefined, to || undefined)) return false;
        if (needle) {
          const hay = [
            t.notes, t.id,
            cats.find(c => c.id === t.categoryId)?.name,
            db.suppliers.find(s => s.id === t.supplierId)?.name,
          ].join(' ').toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [all, q, cat, from, to, cats, db.suppliers]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm(cats));
    setErrors({});
    setOpen(true);
  }

  function openEdit(t: Transaction) {
    setEditing(t.id);
    setForm({
      description: t.notes ?? '',
      amount: String(t.amount),
      categoryId: t.categoryId ?? cats[0]?.id ?? '',
      supplierId: t.supplierId ?? '',
      method: (t.method === 'credit' ? 'cash' : t.method) as PayMethod,
      date: t.date.slice(0, 10),
      notes: '',
    });
    setErrors({});
    setOpen(true);
  }

  function save() {
    const errs: typeof errors = {};
    if (!form.description.trim()) errs.description = 'Enter what you spent on.';
    const amount = Number(form.amount);
    if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) errs.amount = 'Enter an amount greater than zero.';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const description = form.notes.trim()
      ? `${form.description.trim()} — ${form.notes.trim()}`
      : form.description.trim();
    const supplierId = form.supplierId || undefined;
    if (editing) {
      actions.updateTransaction(editing, {
        categoryId: form.categoryId, supplierId, notes: description,
        amount: Math.round(amount), method: form.method, date: form.date,
      });
      actions.toast('Expense updated');
    } else {
      actions.addExpense({
        categoryId: form.categoryId, supplierId, description,
        amount: Math.round(amount), method: form.method, date: form.date,
      });
      actions.toast('Expense recorded');
    }
    setOpen(false);
  }

  function exportCsv() {
    const data: (string | number)[][] = [
      ['Date', 'Description', 'Category', 'Supplier', 'Method', 'Amount (NGN)'],
      ...rows.map(t => [
        t.date.slice(0, 10),
        t.notes ?? '',
        cats.find(c => c.id === t.categoryId)?.name ?? 'Uncategorised',
        db.suppliers.find(s => s.id === t.supplierId)?.name ?? '',
        METHOD_LABEL[t.method] ?? t.method,
        t.amount,
      ]),
    ];
    download(`expenses-${todayKey()}.csv`, csv(data));
    actions.toast(`Exported ${rows.length} expense${rows.length === 1 ? '' : 's'}`);
  }

  return (
    <>
      <PageHead
        eyebrow="Suppliers & costs"
        title="Expenses"
        subtitle="Every naira that leaves the business, categorised and easy to review."
        actions={<>
          <button className="btn btn-secondary hide-mobile" onClick={exportCsv} disabled={!rows.length}>
            <Download size={15} /> Export CSV
          </button>
          <button className="btn btn-primary" onClick={openNew}><Plus size={15} /> Record expense</button>
        </>}
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="This month" value={naira(stats.thisMonth)} icon={<ShoppingBag size={15} />} tone="danger"
          foot={`${stats.count} expense record${stats.count === 1 ? '' : 's'} in total`} />
        <Stat label="Last month" value={naira(stats.lastMonth)} icon={<Receipt size={15} />} tone="blue"
          foot={stats.lastMonth ? `${stats.thisMonth >= stats.lastMonth ? 'Up' : 'Down'} from ${naira(stats.lastMonth)}` : 'No spending last month'} />
        <Stat label="Expense records" value={String(stats.count)} icon={<TrendingDown size={15} />}
          foot="All recorded expenses" />
        <Stat label="Biggest category" value={stats.top?.name ?? '—'} icon={<Tag size={15} />} tone="warn"
          foot={stats.top ? `${naira(stats.top.value)} this month` : 'Nothing spent this month'} />
      </div>

      <div className="grid grid-side" style={{ marginBottom: 16 }}>
        <Card pad>
          <div className="card-head" style={{ padding: '0 0 14px', borderBottom: 0 }}>
            <div><h2>Spending trend</h2><p>Expenses over the last 6 months</p></div>
            <span className="badge">{naira(monthly.reduce((a, m) => a + m.total, 0))} total</span>
          </div>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }}
                  tickFormatter={v => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                <Tooltip formatter={v => naira(Number(v))}
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12, color: 'var(--text)' }} />
                <Bar dataKey="total" name="Expenses" fill="var(--brand)" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card pad>
          <div className="card-head" style={{ padding: '0 0 14px', borderBottom: 0 }}>
            <div><h2>By category</h2><p>This month&apos;s split</p></div>
          </div>
          {!split.rows.length && <p className="small muted" style={{ margin: 0 }}>No expenses recorded this month yet.</p>}
          <div className="stack" style={{ gap: 12 }}>
            {split.rows.map(r => {
              const pct = split.total === 0 ? 0 : Math.round((r.value / split.total) * 100);
              return (
                <div key={r.name}>
                  <div className="row-between" style={{ marginBottom: 5 }}>
                    <span className="small strong">{r.name}</span>
                    <span className="small muted">{naira(r.value)} · {pct}%</span>
                  </div>
                  <div className="progress"><span style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <div><h2>All expenses</h2><p>{rows.length} record{rows.length === 1 ? '' : 's'} matching your filters</p></div>
          <button className="btn btn-secondary btn-sm only-mobile" onClick={exportCsv} disabled={!rows.length}>
            <Download size={14} /> Export
          </button>
        </div>

        <div className="row wrap" style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', gap: 8 }}>
          <div className="row grow" style={{ gap: 6, minWidth: 200 }}>
            <Search size={15} className="muted" />
            <input className="input" aria-label="Search expenses" placeholder="Search description, category or supplier…"
              value={q} onChange={e => setQ(e.target.value)} />
          </div>
          <select className="select" aria-label="Filter by category" style={{ width: 170 }} value={cat}
            onChange={e => setCat(e.target.value)}>
            <option value="">All categories</option>
            {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input className="input" type="date" aria-label="From date" style={{ width: 150 }} value={from}
            onChange={e => setFrom(e.target.value)} />
          <input className="input" type="date" aria-label="To date" style={{ width: 150 }} value={to}
            onChange={e => setTo(e.target.value)} />
        </div>

        {!rows.length ? (
          <Empty icon={<ShoppingBag size={18} />} title="No expenses found"
            body={all.length ? 'Try clearing the filters to see more of your expenses.' : 'Record your first expense to start tracking where your money goes.'}
            action={<button className="btn btn-primary btn-sm" onClick={openNew}><Plus size={14} /> Record expense</button>} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data">
              <thead>
                <tr><th>Date</th><th>Description</th><th>Category</th><th>Supplier</th><th>Method</th><th>Amount</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {rows.map(t => (
                  <tr key={t.id}>
                    <td className="small muted">{fmtDate(t.date, db.settings.dateFormat)}</td>
                    <td className="truncate" style={{ maxWidth: 280 }}><b>{t.notes || 'Expense'}</b><span className="cell-sub mono">{t.id}</span></td>
                    <td><span className="badge">{cats.find(c => c.id === t.categoryId)?.name ?? 'Uncategorised'}</span></td>
                    <td>{db.suppliers.find(s => s.id === t.supplierId)?.name ?? <span className="muted">—</span>}</td>
                    <td className="small">{METHOD_LABEL[t.method] ?? t.method}</td>
                    <td className="money">−{naira(t.amount)}</td>
                    <td>
                      <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                        <button className="btn btn-ghost btn-sm btn-icon" aria-label="Edit expense" onClick={() => openEdit(t)}><Pencil size={14} /></button>
                        <button className="btn btn-ghost btn-sm btn-icon" aria-label="Delete expense" onClick={() => setDel(t)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)}
        title={editing ? 'Edit expense' : 'Record expense'}
        subtitle={editing ? 'Update the details of this expense.' : 'Log money spent and keep your books accurate.'}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>{editing ? 'Save changes' : 'Record expense'}</button>
        </>}>
        <div className="form-grid">
          <Field label="Description" error={errors.description} style={{ gridColumn: '1 / -1' }}>
            <input className="input" aria-invalid={!!errors.description} placeholder="e.g. Fuel for delivery van"
              value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </Field>
          <Field label="Amount (₦)" error={errors.amount}>
            <input className="input" type="number" min={0} step={1} aria-invalid={!!errors.amount} placeholder="0"
              value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
          </Field>
          <Field label="Date">
            <input className="input" type="date" value={form.date}
              onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
          </Field>
          <Field label="Category">
            <select className="select" value={form.categoryId}
              onChange={e => setForm(f => ({ ...f, categoryId: e.target.value }))}>
              {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Supplier (optional)">
            <select className="select" value={form.supplierId}
              onChange={e => setForm(f => ({ ...f, supplierId: e.target.value }))}>
              <option value="">No supplier</option>
              {db.suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Payment method">
            <select className="select" value={form.method}
              onChange={e => setForm(f => ({ ...f, method: e.target.value as PayMethod }))}>
              <option value="cash">Cash</option>
              <option value="transfer">Transfer</option>
              <option value="pos">POS</option>
            </select>
          </Field>
          <Field label="Notes (optional)" hint="Added to the description in your ledger.">
            <textarea className="textarea" rows={2} value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Delete expense"
        title="Delete this expense?"
        body={del ? `“${del.notes || 'Expense'}” (${naira(del.amount)}) will be removed from your books. This cannot be undone.` : ''}
        onConfirm={() => {
          if (!del) return;
          actions.deleteTransaction(del.id);
          actions.toast('Expense deleted');
        }} />
    </>
  );
}
