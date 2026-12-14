'use client';
import Link from 'next/link';
import { ArrowRight, Lock } from 'lucide-react';

// Sign-ups are closed for the demo build: judges and visitors sign in with the
// shared demo account shown on /login.
export default function SignupPage() {
  return (
    <div className="auth-form">
      <span className="brand-mark" style={{ marginBottom: 16 }}><Lock size={18} /></span>
      <h1>Sign-ups are closed</h1>
      <p>This is a demo build. Use the shared demo account on the sign-in page to explore TradeSabi.</p>

      <div className="note" style={{ margin: '18px 0' }}>
        Demo account: <b>demo@tradesabi.app</b> / <b>tradesabi123</b> — already filled in on the sign-in form.
      </div>

      <Link href="/login" className="btn btn-primary btn-block">
        Go to sign in <ArrowRight size={15} />
      </Link>
    </div>
  );
}
