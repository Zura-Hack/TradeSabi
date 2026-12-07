'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react';
import { useDb } from '@/lib/store';
import { deviceKind } from '@/lib/analytics';
import { Field } from '@/components/ui';

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export default function ForgotPasswordPage() {
  const { actions } = useDb();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOk(email)) { setError('Enter a valid email address.'); return; }
    setError('');
    // Demo only: nothing is emailed. We just acknowledge the request honestly.
    actions.recordAuthEvent({
      kind: 'password_forgot', email: email.trim(), method: 'password', success: true,
      device: deviceKind(), source: 'forgot_password_page',
    });
    setSent(true);
  };

  if (sent) {
    return (
      <div className="auth-form">
        <span className="kpi-icon" style={{ width: 44, height: 44, marginBottom: 16 }}><CheckCircle2 size={20} /></span>
        <h1>Check your inbox</h1>
        <p>
          If an account exists for <b>{email.trim()}</b>, a reset link would be sent to it.
        </p>
        <div className="note" style={{ marginBottom: 18 }}>
          Demo only — no email is actually sent and no reset link is created. Use the reset page directly to preview the flow.
        </div>
        <div className="stack" style={{ gap: 10 }}>
          <Link href="/reset-password" className="btn btn-primary btn-block">Preview reset flow</Link>
          <Link href="/login" className="btn btn-ghost btn-block"><ArrowLeft size={15} /> Back to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-form">
      <h1>Forgot password?</h1>
      <p>Enter the email on your account and we&apos;ll tell you what would happen next.</p>

      <form onSubmit={submit} noValidate>
        <Field label="Email" error={error}>
          <input className="input" type="email" autoComplete="email" value={email}
            aria-invalid={!!error} placeholder="you@example.com"
            onChange={e => setEmail(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary btn-block"><Send size={15} /> Send reset link</button>
      </form>

      <div className="note" style={{ marginTop: 18 }}>
        <Mail size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
        Demo only — no email is sent. Any valid email shows the confirmation screen.
      </div>

      <p className="small muted" style={{ textAlign: 'center', marginTop: 18 }}>
        <Link href="/login"><ArrowLeft size={12} style={{ verticalAlign: '-1px' }} /> Back to sign in</Link>
      </p>
    </div>
  );
}
