'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useDb } from '@/lib/store';
import { deviceKind } from '@/lib/analytics';
import { Field } from '@/components/ui';

export default function ResetPasswordPage() {
  const { db, actions } = useDb();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (password.length < 6) next.password = 'Password must be at least 6 characters.';
    if (confirm !== password) next.confirm = 'Passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length) return;
    // Demo only: the new password is not saved anywhere — there is no server account.
    actions.recordAuthEvent({
      kind: 'password_reset', email: db.user.email, userId: db.user.id,
      method: 'password', success: true, device: deviceKind(), source: 'reset_password_page',
    });
    setDone(true);
  };

  if (done) {
    return (
      <div className="auth-form">
        <span className="kpi-icon" style={{ width: 44, height: 44, marginBottom: 16 }}><CheckCircle2 size={20} /></span>
        <h1>Password updated</h1>
        <p>In a real build your password would now be changed. In this demo nothing was stored.</p>
        <div className="note" style={{ marginBottom: 18 }}>
          Demo only — this screen does not change any password or account.
        </div>
        <Link href="/login" className="btn btn-primary btn-block"><ArrowLeft size={15} /> Back to sign in</Link>
      </div>
    );
  }

  return (
    <div className="auth-form">
      <h1>Set a new password</h1>
      <p>Choose a password of at least 6 characters.</p>

      <form onSubmit={submit} noValidate>
        <Field label="New password" error={errors.password}>
          <div style={{ position: 'relative' }}>
            <input className="input" type={show ? 'text' : 'password'} value={password}
              autoComplete="new-password" aria-invalid={!!errors.password} style={{ paddingRight: 40 }}
              onChange={e => setPassword(e.target.value)} />
            <button type="button" className="icon-btn"
              style={{ position: 'absolute', right: 2, top: 2, width: 34, height: 34, border: 0, background: 'none' }}
              onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <Field label="Confirm new password" error={errors.confirm}>
          <input className="input" type={show ? 'text' : 'password'} value={confirm}
            autoComplete="new-password" aria-invalid={!!errors.confirm}
            onChange={e => setConfirm(e.target.value)} />
        </Field>

        <button type="submit" className="btn btn-primary btn-block"><KeyRound size={15} /> Update password</button>
      </form>

      <div className="note" style={{ marginTop: 18 }}>
        Demo only — no password is changed or sent anywhere.
      </div>

      <p className="small muted" style={{ textAlign: 'center', marginTop: 18 }}>
        <Link href="/login"><ArrowLeft size={12} style={{ verticalAlign: '-1px' }} /> Back to sign in</Link>
      </p>
    </div>
  );
}
