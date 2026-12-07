'use client';
import { useMemo, useState } from 'react';
import { Eye, Pencil, Phone, Plus, ShoppingBag, Trash2, Truck, Wallet } from 'lucide-react';
import { useDb } from '@/lib/store';
import { expenses } from '@/lib/selectors';
import type { Supplier, Transaction } from '@/lib/types';
import { fmtDate, naira, todayISO } from '@/lib/format';
import { Card, Confirm, Empty, Field, Modal, PageHead, Stat } from '@/components/ui';

const thisMonthKey = () => todayISO().slice(0, 7);

export default function SuppliersPage() {
  const { db, actions } = useDb();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', notes: '' });
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [view, setView] = useState<string | null>(null);
  const [del, setDel] = useState<Supplier | null>(null);

  const spend = useMemo(() => {
    const withSupplier = expenses(db).filter(t => t.supplierId);
    const month = thisMonthKey();
    const map = new Map<string, { total: number; count: number; last?: string; rows: Transaction[] }>();
    withSupplier.forEach(t => {
      const cur = map.get(t.supplierId!) ?? { total: 0, count: 0, rows: [] };
      cur.total += t.amount;
      cur.count += 1;
      cur.rows.push(t);
      if (!cur.last || t.date > cur.last) cur.last = t.date;
      map.set(t.supplierId!, cur);
    });
    const monthRows = withSupplier.filter(t => t.date.slice(0, 7) === month);
    return {
      map,
      monthTotal: monthRows.reduce((a, t) => a + t.amount, 0),
      monthCount: monthRows.length,
      allTotal: withSupplier.reduce((a, t) => a + t.amount, 0),
    };
  }, [db]);

  const viewed = view ? db.suppliers.find(s => s.id === view) : undefined;
  const viewedSpend = viewed ? spend.map.get(viewed.id) : undefined;
  const viewedRows = useMemo(
    () => (viewed ? expenses(db).filter(t => t.supplierId === viewed.id).sort((a, b) => b.date.localeCompare(a.date)) : []),
    [db, viewed],
  );

  function openNew() {
    setEditing(null);
    setForm({ name: '', phone: '', notes: '' });
    setErrors({});
    setOpen(true);
  }

  function openEdit(s: Supplier) {
    setEditing(s);
    setForm({ name: s.name, phone: s.phone, notes: s.notes ?? '' });
    setErrors({});
    setOpen(true);
  }

  function save() {
    const errs: typeof errors = {};
    if (!form.name.trim()) errs.name = 'Enter the supplier name.';
    if (!form.phone.trim()) errs.phone = 'Enter a phone number.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    actions.saveSupplier({
      id: editing?.id,
      name: form.name.trim(),
      phone: form.phone.trim(),
      notes: form.notes.trim() || undefined,
    });
    actions.toast(editing ? 'Supplier updated' : 'Supplier added');
    setOpen(false);
  }

  return (
    <>
      <PageHead
        eyebrow="Suppliers & costs"
        title="Suppliers"
        subtitle="Who you buy from, what you spend with them, and when you last did."
        actions={<button className="btn btn-primary" onClick={openNew}><Plus size={15} /> Add supplier</button>}
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Suppliers" value={String(db.suppliers.length)} icon={<Truck size={15} />}
          foot={`${spend.map.size} with recorded purchases`} />
        <Stat label="Purchases this month" value={String(spend.monthCount)} icon={<ShoppingBag size={15} />} tone="blue"
          foot="Expenses linked to a supplier" />
        <Stat label="Spend with suppliers this month" value={naira(spend.monthTotal)} icon={<Wallet size={15} />} tone="warn"
          foot="No supplier payables are tracked — this is money already spent" />
        <Stat label="Total supplier spend" value={naira(spend.allTotal)} icon={<Wallet size={15} />} tone="danger"
          foot="All time, from expense records" />
      </div>

      <Card>
        <div className="card-head">
          <div><h2>All suppliers</h2><p>{db.suppliers.length} supplier{db.suppliers.length === 1 ? '' : 's'} on file</p></div>
        </div>

        {!db.suppliers.length ? (
          <Empty icon={<Truck size={18} />} title="No suppliers yet"
            body="Add the businesses and people you buy stock from to track your spending with them."
            action={<button className="btn btn-primary btn-sm" onClick={openNew}><Plus size={14} /> Add supplier</button>} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data">
              <thead>
                <tr><th>Supplier</th><th>Phone</th><th>Notes</th><th>Total spend</th><th>Last purchase</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {db.suppliers.map(s => {
                  const sp = spend.map.get(s.id);
                  return (
                    <tr key={s.id}>
                      <td><b>{s.name}</b><span className="cell-sub mono">{s.id}</span></td>
                      <td className="small">{s.phone}</td>
                      <td className="small muted truncate" style={{ maxWidth: 240 }}>{s.notes || '—'}</td>
                      <td className="money">{naira(sp?.total ?? 0)}</td>
                      <td className="small muted">{sp?.last ? fmtDate(sp.last, db.settings.dateFormat) : '—'}</td>
                      <td>
                        <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          <button className="btn btn-ghost btn-sm btn-icon" aria-label={`View ${s.name}`} onClick={() => setView(s.id)}><Eye size={14} /></button>
                          <button className="btn btn-ghost btn-sm btn-icon" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)}><Pencil size={14} /></button>
                          <button className="btn btn-ghost btn-sm btn-icon" aria-label={`Delete ${s.name}`} onClick={() => setDel(s)}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)}
        title={editing ? 'Edit supplier' : 'Add supplier'}
        subtitle={editing ? "Update this supplier's contact details." : 'Keep supplier contacts in one place.'}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>{editing ? 'Save changes' : 'Add supplier'}</button>
        </>}>
        <Field label="Supplier name" error={errors.name}>
          <input className="input" aria-invalid={!!errors.name} placeholder="e.g. Dangote Distributors"
            value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
        </Field>
        <Field label="Phone number" error={errors.phone}>
          <input className="input" type="tel" aria-invalid={!!errors.phone} placeholder="0803 123 4567"
            value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
        </Field>
        <Field label="Notes (optional)">
          <textarea className="textarea" rows={3} placeholder="What do you buy from them?"
            value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
        </Field>
      </Modal>

      <Modal open={!!viewed} onClose={() => setView(null)} wide
        title={viewed?.name ?? 'Supplier'}
        subtitle="Supplier contact and purchase history.">
        {viewed && (
          <>
            <div className="grid grid-3" style={{ marginBottom: 16 }}>
              <div>
                <div className="tiny muted">Phone</div>
                <div className="row small" style={{ marginTop: 3 }}><Phone size={13} /> {viewed.phone}</div>
              </div>
              <div>
                <div className="tiny muted">Total spend</div>
                <div className="money" style={{ marginTop: 3 }}>{naira(viewedSpend?.total ?? 0)}</div>
              </div>
              <div>
                <div className="tiny muted">Purchases</div>
                <div className="small strong" style={{ marginTop: 3 }}>{viewedSpend?.count ?? 0} recorded</div>
              </div>
            </div>
            {viewed.notes && <div className="note" style={{ marginBottom: 16 }}>{viewed.notes}</div>}

            <h3 className="small strong" style={{ marginBottom: 8 }}>Purchase history</h3>
            {!viewedRows.length ? (
              <p className="small muted" style={{ margin: 0 }}>No expenses have been recorded against this supplier yet.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data">
                  <thead><tr><th>Date</th><th>Description</th><th>Method</th><th>Amount</th></tr></thead>
                  <tbody>
                    {viewedRows.map(t => (
                      <tr key={t.id}>
                        <td className="small muted">{fmtDate(t.date, db.settings.dateFormat)}</td>
                        <td className="truncate" style={{ maxWidth: 260 }}>{t.notes || 'Expense'}</td>
                        <td className="small">{t.method}</td>
                        <td className="money">{naira(t.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Modal>

      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Delete supplier"
        title="Delete this supplier?"
        body={del ? `“${del.name}” will be removed from your supplier list. Their past expense records stay in your books.` : ''}
        onConfirm={() => {
          if (!del) return;
          actions.deleteSupplier(del.id);
          actions.toast('Supplier deleted');
        }} />
    </>
  );
}
