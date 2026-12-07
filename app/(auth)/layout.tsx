import type { Metadata } from 'next';
import Link from 'next/link';
import { Boxes, Check, Mic, Wallet } from 'lucide-react';

export const metadata: Metadata = {
  title: 'TradeSabi — Your books, by voice',
  description: 'Voice-first bookkeeping for Nigerian market traders and small businesses.',
};

const BENEFITS = [
  { icon: Mic, text: 'Record a sale by speaking — no forms, no typing.' },
  { icon: Wallet, text: 'See sales, debts and stock in one clear dashboard.' },
  { icon: Check, text: 'Confirm every entry before it touches your books.' },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <Link href="/" className="brand" style={{ color: '#e9f6ef' }}>
          <span className="brand-mark" style={{ background: '#3fca94', color: '#08251a' }}><Boxes size={18} /></span>
          trade<span style={{ color: '#63ddaa' }}>sabi</span>
        </Link>

        <div className="grow" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 28 }}>
          <div>
            <span className="eyebrow" style={{ color: 'rgba(233,246,239,.7)' }}>Your books, by voice</span>
            <h1 style={{ fontSize: 34, lineHeight: 1.2, fontWeight: 800, maxWidth: 420 }}>
              Run your shop.<br />We&apos;ll keep the books.
            </h1>
            <p style={{ color: '#b6d6c4', fontSize: 14, margin: '14px 0 0', maxWidth: 420, lineHeight: 1.6 }}>
              TradeSabi turns a short voice note into a clean sales ledger, stock count and debt record — built for Nigerian market traders.
            </p>
          </div>

          <div className="auth-list">
            {BENEFITS.map(b => (
              <div key={b.text}>
                <span style={{
                  width: 26, height: 26, borderRadius: 8, background: 'rgba(63,202,148,.18)',
                  display: 'grid', placeItems: 'center', color: '#8fe9c4', flexShrink: 0,
                }}><b.icon size={14} /></span>
                {b.text}
              </div>
            ))}
          </div>

          <figure className="auth-quote" style={{ margin: 0 }}>
            “I used to close my shop and still not know who owed me. Now I speak into my phone and the app sorts it. My books finally make sense.”
            <figcaption style={{ marginTop: 10, fontSize: 12, color: '#9fc4b1' }}>
              <b style={{ color: '#d8ecdf' }}>Mama Nkechi</b> · Provisions store, Ilorin
            </figcaption>
          </figure>
        </div>

        <p className="tiny" style={{ margin: 0, color: '#8fb3a1' }}>
          Demo build — no real accounts or payments are connected.
        </p>
      </aside>

      <div className="auth-panel">
        <div style={{ width: 'min(100%, 380px)' }}>
          {children}
          <p className="tiny muted" style={{ textAlign: 'center', margin: '18px 0 0' }}>
            Demo build — accounts are stored in your browser.
          </p>
        </div>
      </div>
    </div>
  );
}
