'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LogIn } from 'lucide-react';
import { useDb } from '@/lib/store';
import { remoteSync } from '@/lib/services';
import { supabase } from '@/lib/supabase';
import { deviceKind } from '@/lib/analytics';
import { Field } from '@/components/ui';

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const DEMO_EMAIL = 'demo@tradesabi.app';

export default function LoginPage() {
  const { actions } = useDb();
  const router = useRouter();
  const [email, setEmail] = useState(DEMO_EMAIL);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!emailOk(email)) next.email = 'Enter a valid email address.';
    if (password.length < 6) next.password = 'Password must be at least 6 characters.';
    setErrors(next);
    if (Object.keys(next).length) {
      actions.recordAuthEvent({
        kind: 'failed_login', email: email.trim(), method: 'password', success: false,
        device: deviceKind(), source: 'login_page',
        reason: next.password ? 'invalid_password' : 'invalid_email',
      });
      return;
    }

    if (remoteSync) {
      const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        setErrors({ password: error.message });
        actions.recordAuthEvent({
          kind: 'failed_login', email: email.trim(), method: 'password', success: false,
          device: deviceKind(), source: 'login_page', reason: 'server_rejected',
        });
        return;
      }
      actions.updateUser({ email: email.trim() });
    }

    // Without Supabase this is a local demo sign-in, logged for analysis only.
    actions.recordAuthEvent({
      kind: 'login', email: email.trim(), method: remoteSync ? 'supabase' : 'password', success: true,
      device: deviceKind(), source: 'login_page',
    });
    actions.toast(remoteSync ? 'Signed in' : 'Signed in — demo mode');
    router.push('/');
  };

  return (
    <div className="auth-form">
      <h1>Welcome back</h1>
      <p>Sign in to pick up where you left off.</p>

      <form onSubmit={submit} noValidate>
        <Field label="Email" error={errors.email}>
          <input className="input" type="email" autoComplete="email" value={email}
            aria-invalid={!!errors.email} onChange={e => setEmail(e.target.value)} />
        </Field>

        <Field label="Password" error={errors.password}>
          <div style={{ position: 'relative' }}>
            <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password"
              value={password} aria-invalid={!!errors.password} style={{ paddingRight: 40 }}
              onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" />
            <button type="button" className="icon-btn"
              style={{ position: 'absolute', right: 2, top: 2, width: 34, height: 34, border: 0, background: 'none' }}
              onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <div className="row-between" style={{ marginBottom: 18 }}>
          <label className="check">
            <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
            Remember me
          </label>
          <Link href="/forgot-password" className="small">Forgot password?</Link>
        </div>

        <button type="submit" className="btn btn-primary btn-block"><LogIn size={16} /> Sign in</button>
      </form>

      <div className="note" style={{ marginTop: 18 }}>
        Demo account: <b>demo@tradesabi.app</b> / <b>tradesabi123</b> (prefilled email). Sign in and your books follow you on any device.
      </div>

      <p className="small muted" style={{ textAlign: 'center', marginTop: 18 }}>
        New to TradeSabi? <Link href="/signup">Create an account</Link> <ArrowRight size={12} style={{ verticalAlign: '-1px' }} />
      </p>
    </div>
  );
}
