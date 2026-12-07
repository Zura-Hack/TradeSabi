'use client';
import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useDb } from '@/lib/store';

const TKey = 'tradesabi.theme';

function apply(pref: 'light' | 'dark' | 'system') {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { db } = useDb();
  useEffect(() => {
    const pref = db.settings.theme;
    localStorage.setItem(TKey, pref);
    apply(pref);
    if (pref !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [db.settings.theme]);
  return <>{children}</>;
}

export function ThemeToggle() {
  const { db, actions } = useDb();
  const [open, setOpen] = useState(false);
  const current = db.settings.theme;
  const Icon = current === 'dark' ? Moon : current === 'light' ? Sun : Monitor;
  return (
    <div style={{ position: 'relative' }}>
      <button className="icon-btn" aria-label={`Theme: ${current}`} aria-expanded={open}
        onClick={() => setOpen(o => !o)}>
        <Icon size={16} />
      </button>
      {open && (
        <>
          <button className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="card" style={{ position: 'absolute', right: 0, top: 42, width: 160, padding: 6, zIndex: 60 }}>
            {([['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'System', Monitor]] as const).map(([v, label, I]) => (
              <button key={v} className="nav-item" style={{ height: 34, color: current === v ? 'var(--brand)' : undefined }}
                onClick={() => { actions.updateSettings({ theme: v }); setOpen(false); }}>
                <I size={15} /> {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
