'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, UserPlus } from 'lucide-react';
import { useDb } from '@/lib/store';
import { remoteSync } from '@/lib/services';
import { supabase } from '@/lib/supabase';
import { deviceKind } from '@/lib/analytics';
import { Field } from '@/components/ui';

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export default function SignupPage() {
  const { actions } = useDb();
  const router = useRouter();
  const [form, setForm] = useState({ name: '', business: '', email: '', password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = 'Tell us your name.';
    if (!form.business.trim()) next.business = 'Give your business a name.';
    if (!emailOk(form.email)) next.email = 'Enter a valid email address.';
    if (form.password.length < 6) next.password = 'Password must be at least 6 characters.';
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match.';
    if (!terms) next.terms = 'Please accept the terms to continue.';
    setErrors(next);
    if (Object.keys(next).length) return;

    if (remoteSync) {
      const { data, error } = await supabase().auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: { data: { name: form.name.trim(), business: form.business.trim() } },
      });
      if (error) {
        const limited = /rate limit/i.test(error.message);
        setErrors({
          email: limited
            ? 'Email confirmation is switched on for this project, so new sign-ups are limited right now. Sign in with the demo account on the login page.'
            : error.message,
        });
        return;
      }
      if (!data.session) {
        actions.toast('Account created — confirm your email, then sign in');
        router.push('/login');
        return;
      }
    }

    // Local mirror of the profile so the workspace has a name before the first sync.
    actions.updateUser({ name: form.name.trim(), email: form.email.trim() });
    actions.updateBusiness({ name: form.business.trim() });
    actions.recordAuthEvent({
      kind: 'signup', email: form.email.trim(), method: remoteSync ? 'supabase' : 'demo', success: true,
      device: deviceKind(), source: 'signup_page',
    });
    actions.toast(remoteSync ? 'Account created' : 'Account details saved — demo only');
    router.push('/setup');
  };

  return (
    <div className="auth-form">
      <h1>Create your account</h1>
      <p>Set up your shop in a few minutes. Demo only — nothing leaves this browser.</p>

      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <Field label="Your name" error={errors.name}>
            <input className="input" value={form.name} aria-invalid={!!errors.name}
              autoComplete="name" onChange={e => set('name', e.target.value)} />
          </Field>
          <Field label="Business name" error={errors.business}>
            <input className="input" value={form.business} aria-invalid={!!errors.business}
              onChange={e => set('business', e.target.value)} />
          </Field>
        </div>

        <Field label="Email" error={errors.email}>
          <input className="input" type="email" value={form.email} aria-invalid={!!errors.email}
            autoComplete="email" onChange={e => set('email', e.target.value)} />
        </Field>

        <Field label="Password" error={errors.password} hint="At least 6 characters.">
          <div style={{ position: 'relative' }}>
            <input className="input" type={show ? 'text' : 'password'} value={form.password}
              aria-invalid={!!errors.password} autoComplete="new-password" style={{ paddingRight: 40 }}
              onChange={e => set('password', e.target.value)} />
            <button type="button" className="icon-btn"
              style={{ position: 'absolute', right: 2, top: 2, width: 34, height: 34, border: 0, background: 'none' }}
              onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <Field label="Confirm password" error={errors.confirm}>
          <input className="input" type={show ? 'text' : 'password'} value={form.confirm}
            aria-invalid={!!errors.confirm} autoComplete="new-password"
            onChange={e => set('confirm', e.target.value)} />
        </Field>

        <label className="check" style={{ marginBottom: 16, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} style={{ marginTop: 2 }} />
          <span>I understand this is a demo and my data stays in this browser.</span>
        </label>
        {errors.terms && <span className="error" role="alert" style={{ display: 'block', marginTop: -10, marginBottom: 12 }}>{errors.terms}</span>}

        <button type="submit" className="btn btn-primary btn-block"><UserPlus size={16} /> Create account</button>
      </form>

      <p className="small muted" style={{ textAlign: 'center', marginTop: 18 }}>
        Already have an account? <Link href="/login">Sign in</Link> <ArrowRight size={12} style={{ verticalAlign: '-1px' }} />
      </p>
    </div>
  );
}
