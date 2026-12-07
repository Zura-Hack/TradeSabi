'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AlertTriangle, HandCoins, Pencil, Plus, Receipt, Search, Trash2, Users } from 'lucide-react';
import { useDb } from '@/lib/store';
import { customerStats } from '@/lib/selectors';
import { naira } from '@/lib/format';
import { Card, Confirm, Empty, Field, Modal, PageHead, Stat } from '@/components/ui';
import type { Customer } from '@/lib/types';

type FormState = { name: string; phone: string; notes: string };

const blankForm: FormState = { name: '', phone: '', notes: '' };

export default function CustomersPage() {
  const { db, actions } = useDb();

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'name' | 'balance' | 'purchases'>('name');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<FormState>(blankForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return db.customers
      .map(c => ({ customer: c, stats: customerStats(db, c.id) }))
      .filter(({ customer }) =>
        !q ||
        customer.name.toLowerCase().includes(q) ||
        (!!digits && customer.phone.replace(/\D/g, '').includes(digits))
      )
      .sort((a, b) => {
        if (sort === 'balance') return b.stats.balance - a.stats.balance;
        if (sort === 'purchases') return b.stats.purchases - a.stats.purchases;
        return a.customer.name.localeCompare(b.customer.name);
      });
  }, [db, query, sort]);

  const allStats = db.customers.map(c => customerStats(db, c.id));
  const totalOutstanding = allStats.reduce((a, s) => a + s.balance, 0);
  const totalPurchases = allStats.reduce((a, s) => a + s.purchases, 0);
  const withDebt = allStats.filter(s => s.balance > 0).length;

  function openAdd() {
    setEditing(null);
    setForm(blankForm);
    setErrors({});
    setFormOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setForm({ name: c.name, phone: c.phone, notes: c.notes ?? '' });
    setErrors({});
    setFormOpen(true);
  }

  function set(k: keyof FormState) {
    return (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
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
    actions.saveCustomer({ id: editing?.id, name, phone, notes: form.notes.trim() || undefined });
    actions.toast(editing ? 'Customer updated' : 'Customer added');
    setFormOpen(false);
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    actions.deleteCustomer(deleteTarget.id);
    actions.toast('Customer deleted');
  }

  return (
    <>
      <PageHead
        eyebrow="Customers"
        title="Your customers"
        subtitle="Everyone who buys from you, and what they still owe."
        actions={<button className="btn btn-primary" onClick={openAdd}><Plus size={15} /> Add customer</button>}
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Customers" value={String(db.customers.length)} icon={<Users size={15} />}
          foot={<>{db.customers.filter(c => customerStats(db, c.id).count > 0).length} with purchases</>} />
        <Stat label="Total outstanding" value={naira(totalOutstanding)} icon={<HandCoins size={15} />} tone="warn"
          foot={<>{withDebt} {withDebt === 1 ? 'customer owes' : 'customers owe'} you</>} />
        <Stat label="Total purchases" value={naira(totalPurchases)} icon={<Receipt size={15} />} tone="blue"
          foot={<>Across all customers</>} />
        <Stat label="Customers in debt" value={String(withDebt)} icon={<AlertTriangle size={15} />} tone={withDebt > 0 ? 'danger' : ''}
          foot={<>{naira(totalOutstanding)} to collect</>} />
      </div>

      <Card pad>
        <div className="row wrap" style={{ gap: 8 }}>
          <div className="searchbox grow" style={{ maxWidth: 300 }}>
            <Search size={15} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or phone" aria-label="Search customers" />
          </div>
          <span className="grow" />
          <select className="select" style={{ maxWidth: 190 }} value={sort} onChange={e => setSort(e.target.value as typeof sort)} aria-label="Sort customers">
            <option value="name">Sort by name</option>
            <option value="balance">Sort by balance</option>
            <option value="purchases">Sort by purchases</option>
          </select>
          <button className="btn btn-primary" onClick={openAdd}><Plus size={15} /> Add customer</button>
        </div>
      </Card>

      <div style={{ marginTop: 16 }}>
        <Card>
          {!db.customers.length ? (
            <Empty
              icon={<Users size={20} />}
              title="No customers yet"
              body="Add the people you sell to so you can track what they buy and what they owe."
              action={<button className="btn btn-primary" onClick={openAdd}><Plus size={15} /> Add your first customer</button>}
            />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Customer</th><th>Phone</th><th>Transactions</th>
                    <th>Total purchases</th><th>Paid</th><th>Outstanding</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ customer, stats }) => (
                    <tr key={customer.id}>
                      <td>
                        <div className="row" style={{ gap: 10 }}>
                          <span className="avatar round">{customer.name.charAt(0).toUpperCase()}</span>
                          <div>
                            <b>{customer.name}</b>
                            {customer.notes && <span className="cell-sub truncate" style={{ maxWidth: 220 }}>{customer.notes}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="small muted">{customer.phone}</td>
                      <td>{stats.count}</td>
                      <td className="money">{naira(stats.purchases)}</td>
                      <td className="money">{naira(stats.paid)}</td>
                      <td>
                        <span className="money" style={stats.balance > 0 ? { color: 'var(--danger)' } : { color: 'var(--muted)' }}>
                          {naira(stats.balance)}
                        </span>
                        {stats.balance === 0 && <span className="cell-sub">Settled</span>}
                      </td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <Link href={`/customers/detail?id=${customer.id}`} className="btn btn-ghost btn-sm">View</Link>
                          <button className="btn btn-ghost btn-sm" onClick={() => openEdit(customer)}><Pencil size={13} /> Edit</button>
                          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setDeleteTarget(customer)} aria-label={`Delete ${customer.name}`}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr><td colSpan={7} className="muted small" style={{ padding: 24 }}>No customers match your search.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit customer' : 'Add customer'}
        subtitle={editing ? editing.name : 'Add someone you sell to.'}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="customer-form">{editing ? 'Save changes' : 'Add customer'}</button>
        </>}
      >
        <form id="customer-form" onSubmit={submit}>
          <Field label="Full name" error={errors.name}>
            <input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Mama Ngozi" aria-invalid={!!errors.name} />
          </Field>
          <Field label="Phone number" error={errors.phone} hint="Used to reach them about balances.">
            <input className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="e.g. 0803 123 4567" aria-invalid={!!errors.phone} />
          </Field>
          <Field label="Notes (optional)">
            <textarea className="textarea" value={form.notes} onChange={set('notes')} placeholder="Address, preferences, anything useful" />
          </Field>
        </form>
      </Modal>

      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete customer?"
        body={deleteTarget ? `${deleteTarget.name} will be removed from your customer list. Past sales and payments are not changed.` : ''}
        danger
      />
    </>
  );
}
