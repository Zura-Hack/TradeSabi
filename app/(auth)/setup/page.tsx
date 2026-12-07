'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Monitor, Moon, Package, Sun } from 'lucide-react';
import { useDb } from '@/lib/store';
import { Field } from '@/components/ui';

type Step = 1 | 2 | 3;
const BIZ_TYPES = ['Retail shop', 'Provisions store', 'Foodstuff', 'Pharmacy', 'Other'];

export default function SetupPage() {
  const { db, actions } = useDb();
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [skipProduct, setSkipProduct] = useState(false);

  const [biz, setBiz] = useState({
    name: db.business.name, type: db.business.type || BIZ_TYPES[0],
    phone: db.business.phone, address: db.business.address,
  });
  const [product, setProduct] = useState({ name: '', cost: '', price: '', stock: '' });
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(db.settings.theme);
  const [currencyFormat, setCurrencyFormat] = useState<'symbol' | 'code'>(db.settings.currencyFormat);

  const clear = () => setErrors({});

  const nextFromBusiness = () => {
    const next: Record<string, string> = {};
    if (!biz.name.trim()) next.name = 'Give your business a name.';
    if (!biz.type) next.type = 'Choose a business type.';
    if (biz.phone.trim() && biz.phone.replace(/\D/g, '').length < 7) next.phone = 'Enter a valid phone number.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setStep(2);
  };

  const nextFromProduct = () => {
    const next: Record<string, string> = {};
    if (!skipProduct) {
      if (!product.name.trim()) next.name = 'Enter a product name, or skip for now.';
      if (product.cost === '' || isNaN(Number(product.cost)) || Number(product.cost) < 0) next.cost = 'Enter a cost price.';
      if (product.price === '' || isNaN(Number(product.price)) || Number(product.price) <= 0) next.price = 'Enter a selling price.';
      if (product.stock === '' || isNaN(Number(product.stock)) || Number(product.stock) < 0) next.stock = 'Enter the stock on hand.';
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    setStep(3);
  };

  const finish = () => {
    actions.updateBusiness({
      name: biz.name.trim(), type: biz.type, phone: biz.phone.trim(), address: biz.address.trim(),
    });
    actions.updateSettings({ theme, currencyFormat });
    if (!skipProduct && product.name.trim()) {
      actions.saveProduct({
        name: product.name.trim(),
        categoryId: db.categories[0]?.id ?? 'grains',
        costPrice: Math.round(Number(product.cost)),
        price: Math.round(Number(product.price)),
        stock: Math.round(Number(product.stock)),
        lowStockAt: 3,
        unit: 'unit',
      });
    }
    // Demo only: onboarding is a local flag; nothing is sent to a server.
    actions.patchDb({ onboarded: true });
    actions.toast('Setup complete — welcome to TradeSabi');
    router.push('/');
  };

  const pctDone = Math.round((step / 3) * 100);

  return (
    <div className="auth-form" style={{ width: 'min(100%, 440px)' }}>
      <div className="row-between" style={{ marginBottom: 6 }}>
        <span className="eyebrow" style={{ margin: 0 }}>Step {step} of 3</span>
        <span className="tiny muted">{pctDone}%</span>
      </div>
      <div className="progress" style={{ marginBottom: 20 }}><span style={{ width: `${pctDone}%` }} /></div>

      {step === 1 && (
        <>
          <h1>Tell us about your business</h1>
          <p>This is how your name appears on receipts and reports.</p>
          <Field label="Business name" error={errors.name}>
            <input className="input" value={biz.name} aria-invalid={!!errors.name}
              onChange={e => { setBiz(b => ({ ...b, name: e.target.value })); clear(); }} />
          </Field>
          <Field label="Business type" error={errors.type}>
            <select className="select" value={biz.type} onChange={e => { setBiz(b => ({ ...b, type: e.target.value })); clear(); }}>
              {!BIZ_TYPES.includes(biz.type) && biz.type && <option value={biz.type}>{biz.type}</option>}
              {BIZ_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Phone" error={errors.phone} hint="Optional, but useful on customer receipts.">
            <input className="input" value={biz.phone} aria-invalid={!!errors.phone}
              onChange={e => { setBiz(b => ({ ...b, phone: e.target.value })); clear(); }} />
          </Field>
          <Field label="Address" hint="Optional.">
            <textarea className="textarea" value={biz.address}
              onChange={e => setBiz(b => ({ ...b, address: e.target.value }))} />
          </Field>
          <button className="btn btn-primary btn-block" onClick={nextFromBusiness}>
            Continue <ArrowRight size={15} />
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <h1>Add your first product</h1>
          <p>Optional, but it lets you start recording sales right away.</p>
          <Field label="Product name" error={errors.name}>
            <input className="input" value={product.name} aria-invalid={!!errors.name}
              placeholder="e.g. Rice (50kg bag)" disabled={skipProduct}
              onChange={e => { setProduct(p => ({ ...p, name: e.target.value })); clear(); }} />
          </Field>
          <div className="form-grid">
            <Field label="Cost price (₦)" error={errors.cost}>
              <input className="input" inputMode="numeric" value={product.cost} aria-invalid={!!errors.cost}
                disabled={skipProduct} onChange={e => { setProduct(p => ({ ...p, cost: e.target.value })); clear(); }} />
            </Field>
            <Field label="Selling price (₦)" error={errors.price}>
              <input className="input" inputMode="numeric" value={product.price} aria-invalid={!!errors.price}
                disabled={skipProduct} onChange={e => { setProduct(p => ({ ...p, price: e.target.value })); clear(); }} />
            </Field>
            <Field label="Stock on hand" error={errors.stock}>
              <input className="input" inputMode="numeric" value={product.stock} aria-invalid={!!errors.stock}
                disabled={skipProduct} onChange={e => { setProduct(p => ({ ...p, stock: e.target.value })); clear(); }} />
            </Field>
          </div>
          {skipProduct && (
            <div className="note" style={{ marginBottom: 14 }}>
              <Package size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              Product skipped — you can add products later from Products &amp; stock.
            </div>
          )}
          <div className="stack" style={{ gap: 8 }}>
            <button className="btn btn-primary btn-block" onClick={nextFromProduct}>Continue <ArrowRight size={15} /></button>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-ghost" onClick={() => { setStep(1); clear(); }}><ArrowLeft size={15} /> Back</button>
              <button className="btn btn-ghost grow" onClick={() => { setSkipProduct(true); clear(); setStep(3); }}>
                Skip for now
              </button>
            </div>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h1>Set your preferences</h1>
          <p>You can change these any time in Settings.</p>

          <div className="field">
            <label>Theme</label>
            <div className="chips">
              {([['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]] as const).map(([v, label, Icon]) => (
                <button key={v} className={`chip ${theme === v ? 'active' : ''}`} onClick={() => setTheme(v)}>
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Currency display</label>
            <div className="chips">
              <button className={`chip ${currencyFormat === 'symbol' ? 'active' : ''}`} onClick={() => setCurrencyFormat('symbol')}>
                ₦ Symbol
              </button>
              <button className={`chip ${currencyFormat === 'code' ? 'active' : ''}`} onClick={() => setCurrencyFormat('code')}>
                NGN Code
              </button>
            </div>
            <span className="hint">Naira is the only currency supported in this demo.</span>
          </div>

          <div className="note" style={{ marginBottom: 16 }}>
            Demo only — setup writes to this browser, not a server account.
          </div>

          <div className="stack" style={{ gap: 8 }}>
            <button className="btn btn-primary btn-block" onClick={finish}><Check size={15} /> Finish setup</button>
            <button className="btn btn-ghost" onClick={() => { setStep(2); clear(); }}>
              <ArrowLeft size={15} /> Back
            </button>
          </div>
        </>
      )}

      <p className="small muted" style={{ textAlign: 'center', marginTop: 16 }}>
        <Link href="/welcome">Exit setup</Link>
      </p>
    </div>
  );
}
