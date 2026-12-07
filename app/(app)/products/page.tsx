'use client';
import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AlertTriangle, Package, Pencil, Plus, Search, SlidersHorizontal, Tag, Trash2, Wallet,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { lowStock, paymentStatus } from '@/lib/selectors';
import { fmtDate, naira, pct } from '@/lib/format';
import { Card, Confirm, Empty, Field, Modal, PageHead, Stat, StatusBadge } from '@/components/ui';
import type { Product } from '@/lib/types';

const UNITS = ['pieces', 'bags', 'litres', 'cartons'];

type FormState = {
  name: string; categoryId: string; unit: string;
  costPrice: string; price: string; stock: string; lowStockAt: string;
};

const blankForm = (categoryId: string): FormState => ({
  name: '', categoryId, unit: 'pieces', costPrice: '', price: '', stock: '0', lowStockAt: '5',
});

export default function ProductsPage() {
  const { db, actions } = useDb();

  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [lowOnly, setLowOnly] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(() => blankForm(''));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [adjustId, setAdjustId] = useState<string | null>(null);
  const [adjustMode, setAdjustMode] = useState<'delta' | 'set'>('delta');
  const [adjustValue, setAdjustValue] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustError, setAdjustError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  useEffect(() => {
    const focus = new URLSearchParams(window.location.search).get('focus');
    if (focus) setDetailId(focus);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.products.filter(p =>
      (!q || p.name.toLowerCase().includes(q)) &&
      (cat === 'all' || p.categoryId === cat) &&
      (!lowOnly || p.stock <= p.lowStockAt)
    );
  }, [db.products, query, cat, lowOnly]);

  const detail = db.products.find(p => p.id === detailId) ?? null;
  const adjustProduct = db.products.find(p => p.id === adjustId) ?? null;
  const detailMoves = useMemo(
    () => (detailId ? db.stockMoves.filter(m => m.productId === detailId).slice(0, 10) : []),
    [db.stockMoves, detailId],
  );
  const detailSales = useMemo(
    () => (detailId ? db.transactions.filter(t => t.kind === 'sale' && t.lines.some(l => l.productId === detailId)).slice(0, 8) : []),
    [db.transactions, detailId],
  );

  const stockValue = db.products.reduce((a, p) => a + p.costPrice * p.stock, 0);
  const retailValue = db.products.reduce((a, p) => a + p.price * p.stock, 0);
  const lowCount = lowStock(db).length;
  const catName = (id: string) => db.categories.find(c => c.id === id)?.name ?? 'Uncategorised';
  const marginPct = (p: Product) => pct(p.price - p.costPrice, p.price);

  function openAdd() {
    setEditing(null);
    setForm(blankForm(db.categories[0]?.id ?? ''));
    setErrors({});
    setFormOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name, categoryId: p.categoryId, unit: p.unit,
      costPrice: String(p.costPrice), price: String(p.price),
      stock: String(p.stock), lowStockAt: String(p.lowStockAt),
    });
    setErrors({});
    setFormOpen(true);
  }

  function openAdjust(p: Product) {
    setAdjustId(p.id);
    setAdjustMode('delta');
    setAdjustValue('');
    setAdjustReason('');
    setAdjustError('');
  }

  function set(k: keyof FormState) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));
  }

  function submitProduct(e: FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    const cost = Number(form.costPrice || 0);
    const price = Number(form.price || 0);
    const stock = Number(form.stock || 0);
    const low = Number(form.lowStockAt || 0);
    const next: Record<string, string> = {};
    if (!name) next.name = 'Product name is required';
    if (!form.categoryId) next.categoryId = 'Choose a category';
    if (!Number.isFinite(cost) || cost < 0) next.costPrice = 'Cost price must be 0 or more';
    if (!Number.isFinite(price) || price < 0) next.price = 'Selling price must be 0 or more';
    if (!Number.isInteger(stock) || stock < 0) next.stock = 'Stock must be a whole number, 0 or more';
    if (!Number.isInteger(low) || low < 0) next.lowStockAt = 'Threshold must be a whole number, 0 or more';
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    actions.saveProduct({
      id: editing?.id,
      name,
      categoryId: form.categoryId,
      unit: form.unit,
      costPrice: Math.round(cost),
      price: Math.round(price),
      stock,
      lowStockAt: low,
    });
    actions.toast(editing ? 'Product updated' : 'Product added');
    setFormOpen(false);
  }

  function submitAdjust(e: FormEvent) {
    e.preventDefault();
    if (!adjustProduct) return;
    const n = Number(adjustValue);
    if (!Number.isFinite(n)) {
      setAdjustError('Enter a number');
      return;
    }
    if (adjustMode === 'delta' && !Number.isInteger(n)) {
      setAdjustError('Enter a whole number');
      return;
    }
    const delta = adjustMode === 'set' ? n - adjustProduct.stock : n;
    if (!Number.isInteger(delta)) {
      setAdjustError('Stock must be a whole number');
      return;
    }
    if (adjustProduct.stock + delta < 0) {
      setAdjustError('Stock cannot go below zero');
      return;
    }
    if (!adjustReason.trim()) {
      setAdjustError('A reason is required');
      return;
    }
    actions.adjustStock(adjustProduct.id, delta, adjustReason.trim());
    actions.toast('Stock adjusted');
    setAdjustId(null);
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    actions.deleteProduct(deleteTarget.id);
    actions.toast('Product deleted');
    if (detailId === deleteTarget.id) setDetailId(null);
  }

  const priceNum = Number(form.price || 0);
  const costNum = Number(form.costPrice || 0);

  return (
    <>
      <PageHead
        eyebrow="Inventory"
        title="Products & stock"
        subtitle="What you sell, what it costs you, and what is left on the shelf."
        actions={<button className="btn btn-primary" onClick={openAdd}><Plus size={15} /> Add product</button>}
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Products" value={String(db.products.length)} icon={<Package size={15} />}
          foot={<>{db.categories.length} categories</>} />
        <Stat label="Stock value" value={naira(stockValue)} icon={<Wallet size={15} />} tone="blue"
          foot={<>At cost price</>} />
        <Stat label="Retail value" value={naira(retailValue)} icon={<Tag size={15} />}
          foot={<>If everything sells</>} />
        <Stat label="Low stock" value={String(lowCount)} icon={<AlertTriangle size={15} />} tone={lowCount > 0 ? 'warn' : ''}
          foot={lowCount === 1 ? '1 product needs a reorder' : `${lowCount} products need a reorder`} />
      </div>

      <Card pad className="stack" >
        <div className="row wrap" style={{ gap: 8 }}>
          <div className="searchbox grow" style={{ maxWidth: 280 }}>
            <Search size={15} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search products" aria-label="Search products" />
          </div>
          <button className={`chip ${lowOnly ? 'active' : ''}`} onClick={() => setLowOnly(v => !v)} aria-pressed={lowOnly}>
            <SlidersHorizontal size={13} /> Low stock only
          </button>
          <span className="grow" />
          <button className="btn btn-primary" onClick={openAdd}><Plus size={15} /> Add product</button>
        </div>
        <div className="chips">
          <button className={`chip ${cat === 'all' ? 'active' : ''}`} onClick={() => setCat('all')}>All products</button>
          {db.categories.map(c => (
            <button key={c.id} className={`chip ${cat === c.id ? 'active' : ''}`} onClick={() => setCat(c.id)}>{c.name}</button>
          ))}
        </div>
      </Card>

      <div style={{ marginTop: 16 }}>
        <Card>
          {!db.products.length ? (
            <Empty
              icon={<Package size={20} />}
              title="No products yet"
              body="Add the things you sell so you can track stock, cost and profit."
              action={<button className="btn btn-primary" onClick={openAdd}><Plus size={15} /> Add your first product</button>}
            />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Product</th><th>Category</th><th>Cost price</th><th>Selling price</th>
                    <th>Margin</th><th>Stock</th><th>Stock value</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(p => {
                    const low = p.stock <= p.lowStockAt;
                    return (
                      <tr key={p.id} onClick={() => setDetailId(p.id)} tabIndex={0} role="button"
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetailId(p.id); } }}
                        style={{ cursor: 'pointer' }}>
                        <td><b>{p.name}</b><span className="cell-sub">per {p.unit}</span></td>
                        <td className="small muted">{catName(p.categoryId)}</td>
                        <td className="money">{naira(p.costPrice)}</td>
                        <td className="money">{naira(p.price)}</td>
                        <td><span className="small strong">{naira(p.price - p.costPrice)}</span><span className="cell-sub">{marginPct(p)}%</span></td>
                        <td>
                          <span className={`badge ${low ? 'warn' : ''}`}>{p.stock} {p.unit}</span>
                          {low && <span className="cell-sub">Reorder at {p.lowStockAt}</span>}
                        </td>
                        <td className="money">{naira(p.costPrice * p.stock)}</td>
                        <td onClick={e => e.stopPropagation()}>
                          <div className="row" style={{ gap: 4 }}>
                            <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)}><Pencil size={13} /> Edit</button>
                            <button className="btn btn-ghost btn-sm" onClick={() => openAdjust(p)}><SlidersHorizontal size={13} /> Adjust</button>
                            <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setDeleteTarget(p)} aria-label={`Delete ${p.name}`}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!filtered.length && (
                    <tr><td colSpan={8} className="muted small" style={{ padding: 24 }}>No products match your filters.</td></tr>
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
        title={editing ? 'Edit product' : 'Add product'}
        subtitle={editing ? editing.name : 'Add something you sell to your inventory.'}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="product-form">{editing ? 'Save changes' : 'Add product'}</button>
        </>}
      >
        <form id="product-form" onSubmit={submitProduct}>
          <Field label="Product name" error={errors.name}>
            <input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Long grain rice" aria-invalid={!!errors.name} />
          </Field>
          <div className="form-grid">
            <Field label="Category" error={errors.categoryId}>
              <select className="select" value={form.categoryId} onChange={set('categoryId')}>
                {db.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Unit">
              <select className="select" value={form.unit} onChange={set('unit')}>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
            <Field label="Cost price (₦)" error={errors.costPrice}>
              <input className="input" type="number" min="0" value={form.costPrice} onChange={set('costPrice')} placeholder="0" aria-invalid={!!errors.costPrice} />
            </Field>
            <Field label="Selling price (₦)" error={errors.price}>
              <input className="input" type="number" min="0" value={form.price} onChange={set('price')} placeholder="0" aria-invalid={!!errors.price} />
            </Field>
            <Field label="Stock on hand" error={errors.stock}>
              <input className="input" type="number" min="0" step="1" value={form.stock} onChange={set('stock')} aria-invalid={!!errors.stock} />
            </Field>
            <Field label="Low-stock threshold" error={errors.lowStockAt} hint="Warn me when stock falls to this number.">
              <input className="input" type="number" min="0" step="1" value={form.lowStockAt} onChange={set('lowStockAt')} aria-invalid={!!errors.lowStockAt} />
            </Field>
          </div>
          {priceNum < costNum && (
            <div className="note warn row" style={{ alignItems: 'flex-start' }}>
              <AlertTriangle size={14} />
              <span>Selling price is below cost price. You will lose money on every sale.</span>
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={!!adjustProduct}
        onClose={() => setAdjustId(null)}
        title="Adjust stock"
        subtitle={adjustProduct ? `${adjustProduct.name} · ${adjustProduct.stock} ${adjustProduct.unit} on hand` : ''}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setAdjustId(null)}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="adjust-form">Save adjustment</button>
        </>}
      >
        {adjustProduct && (
          <form id="adjust-form" onSubmit={submitAdjust}>
            <Field label="Adjustment type">
              <select className="select" value={adjustMode} onChange={e => { setAdjustMode(e.target.value as 'delta' | 'set'); setAdjustError(''); }}>
                <option value="delta">Add or remove stock (+/−)</option>
                <option value="set">Set stock to a number</option>
              </select>
            </Field>
            <div className="form-grid">
              <Field label={adjustMode === 'delta' ? 'Change in stock' : 'New stock level'}>
                <input className="input" type="number" step="1" value={adjustValue}
                  onChange={e => { setAdjustValue(e.target.value); setAdjustError(''); }}
                  placeholder={adjustMode === 'delta' ? 'e.g. 10 or -3' : String(adjustProduct.stock)} />
              </Field>
              <Field label="Reason">
                <input className="input" value={adjustReason}
                  onChange={e => { setAdjustReason(e.target.value); setAdjustError(''); }}
                  placeholder="e.g. Restock, damaged goods" />
              </Field>
            </div>
            {adjustValue && Number.isFinite(Number(adjustValue)) && Number.isInteger(Number(adjustValue)) && (
              <div className="note">
                New stock will be{' '}
                <b>
                  {adjustProduct.stock + (adjustMode === 'set' ? Number(adjustValue) - adjustProduct.stock : Number(adjustValue))}{' '}
                  {adjustProduct.unit}
                </b>
              </div>
            )}
            {adjustError && <div className="field"><span className="error" role="alert">{adjustError}</span></div>}
          </form>
        )}
      </Modal>

      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete product?"
        body={deleteTarget ? `${deleteTarget.name} will be removed from your inventory. Past sales that mention it are not changed.` : ''}
        danger
      />

      <Modal
        open={!!detail}
        onClose={() => setDetailId(null)}
        title={detail ? detail.name : 'Product'}
        subtitle={detail ? `${catName(detail.categoryId)} · sold per ${detail.unit}` : ''}
        wide
        footer={detail ? <>
          <button className="btn btn-secondary" onClick={() => { setDetailId(null); openEdit(detail); }}><Pencil size={14} /> Edit</button>
          <button className="btn btn-primary" onClick={() => { setDetailId(null); openAdjust(detail); }}><SlidersHorizontal size={14} /> Adjust stock</button>
        </> : undefined}
      >
        {detail && (
          <>
            <div className="grid grid-3" style={{ marginBottom: 16 }}>
              <div>
                <div className="label">In stock</div>
                <div className="money" style={{ fontSize: 18 }}>{detail.stock} {detail.unit}</div>
                {detail.stock <= detail.lowStockAt && <span className="badge warn">Low stock</span>}
              </div>
              <div>
                <div className="label">Cost / selling price</div>
                <div className="money" style={{ fontSize: 18 }}>{naira(detail.costPrice)} <span className="muted">→</span> {naira(detail.price)}</div>
                <span className="cell-sub">Warn at {detail.lowStockAt} {detail.unit}</span>
              </div>
              <div>
                <div className="label">Margin</div>
                <div className="money" style={{ fontSize: 18 }}>{naira(detail.price - detail.costPrice)}</div>
                <span className="cell-sub">{marginPct(detail)}% · stock value {naira(detail.costPrice * detail.stock)}</span>
              </div>
            </div>

            <div className="divider" />
            <div className="row-between" style={{ marginBottom: 8 }}>
              <h2 style={{ fontSize: 14 }}>Stock movements</h2>
              <span className="tiny muted">Latest 10</span>
            </div>
            {detailMoves.length ? (
              <div className="stack" style={{ gap: 0 }}>
                {detailMoves.map(m => (
                  <div key={m.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <b className="small">{m.reason || 'Adjustment'}</b>
                      <span className="cell-sub">{fmtDate(m.at, db.settings.dateFormat)}</span>
                    </div>
                    <span className={`badge ${m.delta >= 0 ? 'ok' : 'danger'}`}>{m.delta > 0 ? '+' : ''}{m.delta} {detail.unit}</span>
                  </div>
                ))}
              </div>
            ) : <p className="small muted" style={{ margin: 0 }}>No stock movements yet.</p>}

            <div className="divider" />
            <div className="row-between" style={{ marginBottom: 8 }}>
              <h2 style={{ fontSize: 14 }}>Recent sales with this product</h2>
              <span className="tiny muted">Latest 8</span>
            </div>
            {detailSales.length ? (
              <div className="stack" style={{ gap: 0 }}>
                {detailSales.map(s => {
                  const line = s.lines.find(l => l.productId === detail.id);
                  return (
                    <div key={s.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                      <div>
                        <b className="mono tiny">{s.id}</b>
                        <span className="cell-sub">{fmtDate(s.date, db.settings.dateFormat)} · {s.customerId ? db.customers.find(c => c.id === s.customerId)?.name ?? 'Customer' : 'Walk-in'}</span>
                      </div>
                      <div className="row" style={{ gap: 10 }}>
                        <span className="small muted">{line ? `${line.qty} × ${naira(line.unitPrice)}` : '—'}</span>
                        <StatusBadge status={paymentStatus(db, s)} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <p className="small muted" style={{ margin: 0 }}>No sales include this product yet.</p>}
          </>
        )}
      </Modal>
    </>
  );
}
