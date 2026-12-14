'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Bot, Building2, Database, Download, Image as ImageIcon, KeyRound,
  Monitor, Moon, Plug, RotateCcw, Save, Sun, User as UserIcon, Wallet,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { authSummary, averageSessionMinutes, loginSeries, profileCompleteness } from '@/lib/analytics';
import { csv, download, fmtDate, fmtDateTime, naira, todayISO } from '@/lib/format';
import type { Business } from '@/lib/types';
import { Card, Confirm, Field, PageHead } from '@/components/ui';

type Tab = 'business' | 'preferences' | 'account' | 'integrations' | 'data';

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'business', label: 'Business profile', icon: Building2 },
  { id: 'preferences', label: 'Preferences', icon: Monitor },
  { id: 'account', label: 'Account', icon: UserIcon },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'data', label: 'Data', icon: Database },
];

const BIZ_TYPES = ['Retail shop', 'Provisions store', 'Foodstuff', 'Pharmacy', 'Other'];
const LANGUAGES: { v: 'en' | 'pcm' | 'yo' | 'ha' | 'ig'; label: string }[] = [
  { v: 'en', label: 'English' },
  { v: 'pcm', label: 'Nigerian Pidgin' },
  { v: 'yo', label: 'Yoruba' },
  { v: 'ha', label: 'Hausa' },
  { v: 'ig', label: 'Igbo' },
];
const THEMES: { v: 'light' | 'dark' | 'system'; label: string; icon: React.ElementType }[] = [
  { v: 'light', label: 'Light', icon: Sun },
  { v: 'dark', label: 'Dark', icon: Moon },
  { v: 'system', label: 'System', icon: Monitor },
];
const NOTIFY: { key: 'lowStock' | 'debts' | 'voice' | 'payments'; label: string; hint: string }[] = [
  { key: 'lowStock', label: 'Low stock alerts', hint: 'When a product drops to its reorder level.' },
  { key: 'debts', label: 'Debt reminders', hint: 'When a customer balance goes overdue.' },
  { key: 'voice', label: 'Voice note reviews', hint: 'When a transcript needs your confirmation.' },
  { key: 'payments', label: 'Payment receipts', hint: 'When a customer pays towards a balance.' },
];

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export default function SettingsPage() {
  const { db, actions } = useDb();
  const [tab, setTab] = useState<Tab>('business');
  const [confirmReset, setConfirmReset] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Local drafts, re-synced whenever the saved values change (e.g. after hydration or reset).
  const [biz, setBiz] = useState<Business>(db.business);
  const [bizDirty, setBizDirty] = useState(false);
  const [bizErr, setBizErr] = useState<{ name?: string; phone?: string }>({});
  const [acc, setAcc] = useState({
    name: db.user.name, email: db.user.email, phone: db.user.phone ?? '', location: db.user.location ?? '',
  });
  const [accErr, setAccErr] = useState<{ name?: string; email?: string }>({});
  // Sync the draft with saved values, but never clobber edits in progress.
  useEffect(() => { if (!bizDirty) setBiz(db.business); }, [db.business, bizDirty]);
  useEffect(() => setAcc({
    name: db.user.name, email: db.user.email, phone: db.user.phone ?? '', location: db.user.location ?? '',
  }), [db.user]);

  const usage = authSummary(db);
  const completeness = profileCompleteness(db.user);
  const avgSession = averageSessionMinutes(db);
  const trend = loginSeries(db, 7);

  const saveBusiness = () => {
    const e: typeof bizErr = {};
    if (!biz.name.trim()) e.name = 'Give your business a name.';
    if (biz.phone.trim() && biz.phone.replace(/\D/g, '').length < 7) e.phone = 'Enter a valid phone number.';
    setBizErr(e);
    if (Object.keys(e).length) return;
    actions.updateBusiness({ ...biz, name: biz.name.trim() });
    setBizDirty(false);
    actions.toast('Business profile saved');
  };

  const saveAccount = () => {
    const e: typeof accErr = {};
    if (!acc.name.trim()) e.name = 'Your name cannot be empty.';
    if (!emailOk(acc.email)) e.email = 'Enter a valid email address.';
    setAccErr(e);
    if (Object.keys(e).length) return;
    actions.updateUser({
      name: acc.name.trim(), email: acc.email.trim(),
      phone: acc.phone.trim() || undefined, location: acc.location.trim() || undefined,
    });
    actions.toast('Account details saved');
  };

  const onLogo = (file?: File) => {
    setUploadError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { setUploadError('Choose an image file (PNG, JPG or SVG).'); return; }
    if (file.size > 2 * 1024 * 1024) { setUploadError('Image is too large — keep it under 2 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      actions.updateBusiness({ logo: String(reader.result) });
      actions.toast('Logo updated');
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => {
    actions.updateBusiness({ logo: undefined });
    actions.toast('Logo removed');
  };

  const setNotify = (key: (typeof NOTIFY)[number]['key'], value: boolean) => {
    actions.updateSettings({ notify: { ...db.settings.notify, [key]: value } });
    actions.toast('Notification preference saved');
  };

  const resetDemo = () => {
    actions.resetDemo();
    setBizDirty(false);
    actions.toast('Demo data reset');
  };

  const exportData = () => {
    download(`tradesabi-data-${todayISO().slice(0, 10)}.json`, JSON.stringify(db, null, 2), 'application/json');
    actions.toast('Data exported as JSON');
  };

  const exportAuthEvents = () => {
    const rows: (string | number)[][] = [
      ['id', 'kind', 'email', 'userId', 'method', 'success', 'at', 'device', 'source', 'reason'],
      ...[...db.authEvents]
        .sort((a, b) => a.at.localeCompare(b.at))
        .map(e => [
          e.id, e.kind, e.email, e.userId ?? '', e.method, e.success ? 1 : 0,
          e.at, e.device ?? '', e.source ?? '', e.reason ?? '',
        ]),
    ];
    download(`tradesabi-auth-${todayISO().slice(0, 10)}.csv`, csv(rows));
    actions.toast('Auth events exported as CSV');
  };

  return (
    <>
      <PageHead
        eyebrow="Workspace"
        title="Settings"
        subtitle="Manage your business profile, preferences and demo data."
      />

      <div className="tabs">
        {TABS.map(t => (
          <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}>
            <t.icon size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'business' && (
        <Card pad>
          <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
            <div><h2>Business profile</h2><p>How your business appears across TradeSabi.</p></div>
          </div>
          <div className="row" style={{ alignItems: 'flex-start', marginBottom: 18 }}>
            <div style={{
              width: 64, height: 64, borderRadius: 16, border: '1px solid var(--border)',
              background: 'var(--surface-3)', display: 'grid', placeItems: 'center', overflow: 'hidden', flexShrink: 0,
            }}>
              {biz.logo
                ? <img src={biz.logo} alt="Business logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <ImageIcon size={22} className="muted" />}
            </div>
            <div className="grow">
              <div className="row wrap">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                  <ImageIcon size={14} /> Upload logo
                </button>
                {biz.logo && <button type="button" className="btn btn-ghost btn-sm" onClick={removeLogo}>Remove</button>}
              </div>
              <p className="tiny muted" style={{ margin: '6px 0 0' }}>
                Stored in your browser as a data URL. PNG, JPG or SVG under 2 MB.
              </p>
              {uploadError && <span className="error" role="alert">{uploadError}</span>}
              <input ref={fileRef} type="file" accept="image/*" hidden
                onChange={e => { onLogo(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
          </div>

          <div className="form-grid">
            <Field label="Business name" error={bizErr.name}>
              <input className="input" value={biz.name} aria-invalid={!!bizErr.name}
                onChange={e => { setBiz({ ...biz, name: e.target.value }); setBizDirty(true); }} />
            </Field>
            <Field label="Business type">
              <select className="select" value={biz.type} onChange={e => { setBiz({ ...biz, type: e.target.value }); setBizDirty(true); }}>
                {!BIZ_TYPES.includes(biz.type) && biz.type && <option value={biz.type}>{biz.type}</option>}
                {BIZ_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Phone" error={bizErr.phone} hint="Customers may see this on receipts.">
              <input className="input" value={biz.phone} aria-invalid={!!bizErr.phone}
                onChange={e => { setBiz({ ...biz, phone: e.target.value }); setBizDirty(true); }} />
            </Field>
            <Field label="Currency" hint="Naira is the only currency supported in this demo.">
              <input className="input" value="NGN — Nigerian Naira" disabled />
            </Field>
          </div>
          <Field label="Address">
            <textarea className="textarea" value={biz.address}
              onChange={e => { setBiz({ ...biz, address: e.target.value }); setBizDirty(true); }} />
          </Field>
          <button className="btn btn-primary" onClick={saveBusiness}><Save size={15} /> Save profile</button>
        </Card>
      )}

      {tab === 'preferences' && (
        <div className="stack">
          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
              <div><h2>Appearance &amp; format</h2><p>These apply to this browser immediately.</p></div>
            </div>
            <div className="field">
              <label>Theme</label>
              <div className="chips">
                {THEMES.map(t => (
                  <button key={t.v} className={`chip ${db.settings.theme === t.v ? 'active' : ''}`}
                    onClick={() => { actions.updateSettings({ theme: t.v }); actions.toast(`Theme set to ${t.label}`); }}>
                    <t.icon size={14} /> {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-grid">
              <Field label="Language" hint="Only the English interface is implemented in this demo.">
                <select className="select" value={db.settings.language}
                  onChange={e => {
                    actions.updateSettings({ language: e.target.value as typeof db.settings.language });
                    actions.toast('Language preference saved');
                  }}>
                  {LANGUAGES.map(l => <option key={l.v} value={l.v}>{l.label}</option>)}
                </select>
              </Field>
              <Field label="Date format" hint={`Example: ${fmtDate(todayISO(), db.settings.dateFormat)}`}>
                <select className="select" value={db.settings.dateFormat}
                  onChange={e => {
                    actions.updateSettings({ dateFormat: e.target.value as typeof db.settings.dateFormat });
                    actions.toast('Date format saved');
                  }}>
                  <option value="dmy">Day / Month / Year</option>
                  <option value="mdy">Month / Day / Year</option>
                  <option value="iso">Year - Month - Day</option>
                </select>
              </Field>
            </div>
            <div className="field">
              <label>Currency format</label>
              <div className="chips">
                {(['symbol', 'code'] as const).map(v => (
                  <button key={v} className={`chip ${db.settings.currencyFormat === v ? 'active' : ''}`}
                    onClick={() => { actions.updateSettings({ currencyFormat: v }); actions.toast('Currency format saved'); }}>
                    {naira(125000, { format: v })}{v === 'symbol' ? ' — symbol' : ' — code'}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 8 }}>
              <div><h2>Notifications</h2><p>Choose which alerts show up in your inbox.</p></div>
            </div>
            {NOTIFY.map(n => (
              <label key={n.key} className="row-between" style={{ padding: '12px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
                <span>
                  <b className="small">{n.label}</b>
                  <span className="cell-sub">{n.hint}</span>
                </span>
                <input type="checkbox" className="check" style={{ width: 18, height: 18, accentColor: 'var(--brand)' }}
                  checked={db.settings.notify[n.key]} onChange={e => setNotify(n.key, e.target.checked)} />
              </label>
            ))}
          </Card>
        </div>
      )}

      {tab === 'account' && (
        <div className="stack">
          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
              <div><h2>Account details</h2><p>This is a demo account stored in your browser — nothing is sent to a server.</p></div>
            </div>
            <div className="form-grid">
              <Field label="Display name" error={accErr.name}>
                <input className="input" value={acc.name} aria-invalid={!!accErr.name}
                  onChange={e => setAcc({ ...acc, name: e.target.value })} />
              </Field>
              <Field label="Email" error={accErr.email}>
                <input className="input" type="email" value={acc.email} aria-invalid={!!accErr.email}
                  onChange={e => setAcc({ ...acc, email: e.target.value })} />
              </Field>
              <Field label="Phone" hint="Optional. Used on receipts and reminders.">
                <input className="input" value={acc.phone}
                  onChange={e => setAcc({ ...acc, phone: e.target.value })} />
              </Field>
              <Field label="Location" hint="Optional. Lets reports compare performance by area.">
                <input className="input" value={acc.location}
                  onChange={e => setAcc({ ...acc, location: e.target.value })} />
              </Field>
              <Field label="Role" hint="Roles arrive when real accounts are added.">
                <input className="input" value={db.user.role} readOnly disabled />
              </Field>
              <Field label="Last sign in" hint="Read from the local auth log, not a server.">
                <input className="input" value={db.user.lastLoginAt ? fmtDateTime(db.user.lastLoginAt) : 'Never'} readOnly disabled />
              </Field>
            </div>
            <button className="btn btn-primary" onClick={saveAccount}><Save size={15} /> Save account</button>
          </Card>

          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
              <div><h2>Change password</h2><p>Password management arrives with the backend.</p></div>
            </div>
            <div className="form-grid">
              <Field label="Current password"><input className="input" type="password" disabled placeholder="••••••" /></Field>
              <Field label="New password"><input className="input" type="password" disabled placeholder="••••••" /></Field>
            </div>
            <div className="note"><KeyRound size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              Passwords are disabled in the demo. There is no server account to secure yet.
            </div>
          </Card>
        </div>
      )}

      {tab === 'integrations' && (
        <Card>
          <div className="card-head">
            <div><h2>Integrations</h2><p>How TradeSabi connects to the services it relies on.</p></div>
          </div>
          <div>
            {[
              { icon: Bot, name: 'Voice transcription', desc: 'Speech recognition runs in your browser (Chrome or Edge). Audio is never uploaded.', badge: 'Browser', tone: 'info' },
              { icon: Database, name: 'Supabase', desc: 'Cloud sync, real accounts and multi-device access.', badge: 'Cloud sync', tone: 'ok' },
              { icon: Plug, name: 'Receipts & reminders', desc: 'Send receipts and payment reminders to customers.', badge: 'Coming soon', tone: '' },
            ].map(row => (
              <div key={row.name} className="list-row" style={{ alignItems: 'flex-start' }}>
                <span className="kpi-icon blue"><row.icon size={15} /></span>
                <span className="grow">
                  <b className="small">{row.name}</b>
                  <span className="cell-sub" style={{ whiteSpace: 'normal' }}>{row.desc}</span>
                </span>
                <span className={`badge ${row.tone}`}>{row.badge}</span>
                <button className="btn btn-secondary btn-sm" disabled>Connect</button>
              </div>
            ))}
          </div>
          <div style={{ padding: '14px 18px' }}>
            <p className="tiny muted" style={{ margin: 0 }}>
              Nothing on this page is actually connected. Buttons stay disabled until real integrations are built.
            </p>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="stack">
          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
              <div><h2>Your data</h2><p>Everything lives in this browser. Take a copy whenever you like.</p></div>
            </div>
            <div className="row-between wrap" style={{ gap: 12 }}>
              <div className="grow" style={{ minWidth: 220 }}>
                <b className="small">Export all data as JSON</b>
                <p className="tiny muted" style={{ margin: '4px 0 0' }}>
                  Includes your products, transactions, customers, settings and notifications.
                </p>
              </div>
              <button className="btn btn-secondary" onClick={exportData}><Download size={15} /> Export JSON</button>
            </div>
            <div className="row-between wrap" style={{ gap: 12, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div className="grow" style={{ minWidth: 220 }}>
                <b className="small">Export auth &amp; login events</b>
                <p className="tiny muted" style={{ margin: '4px 0 0' }}>
                  Flat CSV of sign ups, sign ins, failures and sign outs — ready for pandas or the Python script.
                </p>
              </div>
              <button className="btn btn-secondary" onClick={exportAuthEvents}><Download size={15} /> Export CSV</button>
            </div>
          </Card>

          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
              <div><h2>Usage &amp; login analytics</h2><p>Computed from the local auth log — the shape a backend can keep.</p></div>
            </div>
            {([
              ['Successful sign ins', String(usage.logins)],
              ['Failed attempts', String(usage.failedLogins)],
              ['Success rate', `${usage.successRate}%`],
              ['Active days', String(usage.activeDays)],
              ['Current streak', `${usage.streakDays} day${usage.streakDays === 1 ? '' : 's'}`],
              ['Average session', `${avgSession} min`],
              ['Known accounts', String(usage.uniqueEmails)],
              ['Profile completeness', `${completeness.score}%`],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="row-between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <span className="small">{label}</span>
                <b className="small">{value}</b>
              </div>
            ))}
            <p className="tiny muted" style={{ margin: '12px 0 0' }}>
              Last 7 days: {trend.reduce((a, p) => a + p.logins, 0)} sign in(s).
              {completeness.missing.length > 0
                ? ` Add ${completeness.missing.join(', ')} to complete the profile.`
                : ' Your profile is complete.'}
            </p>
          </Card>

          <Card pad>
            <div className="card-head" style={{ padding: '0 0 16px', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
              <div><h2>Reset demo data</h2><p>Start again with fresh sample data.</p></div>
            </div>
            <div className="row-between wrap" style={{ gap: 12 }}>
              <div className="grow" style={{ minWidth: 220 }}>
                <b className="small">This replaces everything</b>
                <p className="tiny muted" style={{ margin: '4px 0 0' }}>
                  Your saved products, sales and settings will be replaced by the demo seed. Export first if you need a copy.
                </p>
              </div>
              <button className="btn btn-danger" onClick={() => setConfirmReset(true)}><RotateCcw size={15} /> Reset demo</button>
            </div>
          </Card>

          <div className="note">
            <Wallet size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Demo only — accounts and data are stored in your browser, not on a server.
          </div>
        </div>
      )}

      <Confirm
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={resetDemo}
        title="Reset demo data?"
        body="All products, transactions, customers and settings saved in this browser will be replaced by the original demo seed. This cannot be undone."
        danger
        confirmLabel="Reset everything"
      />
    </>
  );
}
