'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Boxes, PlayCircle, UserPlus } from 'lucide-react';
import { useDb } from '@/lib/store';

export default function WelcomePage() {
  const { db, actions } = useDb();
  const router = useRouter();

  // Demo only: marks onboarding complete and opens the seeded workspace.
  const continueDemo = () => {
    actions.patchDb({ onboarded: true });
    actions.toast('Demo workspace ready');
    router.push('/');
  };

  return (
    <div className="auth-form">
      <div className="row" style={{ marginBottom: 22 }}>
        <span className="brand-mark"><Boxes size={18} /></span>
        <span style={{ font: '800 22px var(--font-head)', letterSpacing: '-.8px' }}>TradeSabi</span>
      </div>

      <span className="eyebrow">Your books, by voice</span>
      <h1>Bookkeeping that fits your day.</h1>
      <p>
        Record sales by speaking, track who owes you, and know your stock — without a spreadsheet.
        {db.business.name && <> Built for shops like <b>{db.business.name}</b>.</>}
      </p>

      <div className="stack" style={{ gap: 10 }}>
        <Link href="/signup" className="btn btn-primary btn-block">
          <UserPlus size={16} /> Get started
        </Link>
        <Link href="/login" className="btn btn-secondary btn-block">
          I already have an account <ArrowRight size={15} />
        </Link>
        <button className="btn btn-ghost btn-block" onClick={continueDemo}>
          <PlayCircle size={16} /> Continue with demo data
        </button>
      </div>

      <div className="note" style={{ marginTop: 20 }}>
        Demo only — accounts are stored in your browser. No server account is created.
      </div>
    </div>
  );
}
