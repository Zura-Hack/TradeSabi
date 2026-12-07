'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell, Bot, Boxes, ChevronRight, FileBarChart, HandCoins, LayoutDashboard, LogOut, Menu, Mic,
  Package, Plus, Search, Settings as Cog, ShoppingBag, Truck, Users, Wallet, X,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { awaitingVoice, searchAll } from '@/lib/selectors';
import { ThemeToggle } from './theme';
import { Toaster } from './ui';

const NAV: { label: string; items: { href: string; label: string; icon: React.ElementType; badge?: 'voice' | 'notif' }[] }[] = [
  { label: 'Workspace', items: [
    { href: '/', label: 'Overview', icon: LayoutDashboard },
    { href: '/ledger', label: 'Sales ledger', icon: Wallet },
    { href: '/voice', label: 'Voice inbox', icon: Mic, badge: 'voice' },
    { href: '/products', label: 'Products & stock', icon: Package },
    { href: '/customers', label: 'Customers', icon: Users },
    { href: '/debts', label: 'Debts & payments', icon: HandCoins },
  ] },
  { label: 'Suppliers & costs', items: [
    { href: '/suppliers', label: 'Suppliers', icon: Truck },
    { href: '/expenses', label: 'Expenses', icon: ShoppingBag },
  ] },
  { label: 'Insights', items: [
    { href: '/reports', label: 'Reports', icon: FileBarChart },
    { href: '/assistant', label: 'AI assistant', icon: Bot },
  ] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { db, actions } = useDb();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const awaiting = awaitingVoice(db).length;
  const unread = db.notifications.filter(n => !n.read).length;

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const active = [...NAV.flatMap(g => g.items)].filter(i => i.href !== '/' && path.startsWith(i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]
    ?? (path === '/' ? NAV[0].items[0] : undefined);

  return (
    <div className="app">
      {open && <button className="scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <Link href="/" className="brand">
          <span className="brand-mark"><Boxes size={18} /></span>
          trade<em>sabi</em>
        </Link>
        <Link href="/settings" className="workspace">
          <span className="avatar">{db.business.name.slice(0, 2).toUpperCase()}</span>
          <span className="grow"><b className="truncate">{db.business.name}</b><small>Business workspace</small></span>
          <ChevronRight size={15} />
        </Link>
        {NAV.map(g => (
          <div className="nav-group" key={g.label}>
            <div className="nav-label">{g.label}</div>
            {g.items.map(item => {
              const isActive = active?.href === item.href;
              const n = item.badge === 'voice' ? awaiting : 0;
              return (
                <Link key={item.href} href={item.href} className={`nav-item ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}>
                  <item.icon size={17} />
                  {item.label}
                  {n > 0 && <span className="nav-count">{n}</span>}
                </Link>
              );
            })}
          </div>
        ))}
        <div className="sidebar-foot">
          <Link href="/notifications" className={`nav-item ${path === '/notifications' ? 'active' : ''}`}>
            <Bell size={17} /> Notifications
            {unread > 0 && <span className="nav-count">{unread}</span>}
          </Link>
          <Link href="/settings" className={`nav-item ${path === '/settings' ? 'active' : ''}`}>
            <Cog size={17} /> Settings
          </Link>
          <div className="row" style={{ padding: '10px 6px 0' }}>
            <span className="avatar round">{db.user.name.split(' ').map(w => w[0]).join('').slice(0, 2)}</span>
            <div className="grow truncate">
              <div className="small strong truncate">{db.user.name}</div>
              <div className="tiny muted truncate">{db.user.role} account</div>
            </div>
            <button className="icon-btn" aria-label="Sign out" title="Sign out"
              onClick={() => {
                actions.signOut();
                actions.toast('Signed out — demo mode');
                router.push('/login');
              }}>
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn only-mobile" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={18} /></button>
          <nav className="crumbs hide-mobile" aria-label="Breadcrumb">
            <span>{db.business.name}</span><ChevronRight size={13} />
            <b>{active?.label ?? 'Overview'}</b>
          </nav>
          <div className="topbar-right">
            <button className="searchbox" onClick={() => setSearchOpen(true)} aria-label="Search (Ctrl K)">
              <Search size={15} />
              <span className="grow" style={{ textAlign: 'left', fontSize: 13 }}>Search…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <ThemeToggle />
            <Link href="/notifications" className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
              <Bell size={16} />
              {unread > 0 && <span className="dot-badge" />}
            </Link>
            <Link href="/ledger?new=1" className="btn btn-primary btn-sm"><Plus size={15} /> Record</Link>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
      {searchOpen && <GlobalSearch onClose={() => setSearchOpen(false)} />}
      <Toaster />
    </div>
  );
}

function GlobalSearch({ onClose }: { onClose: () => void }) {
  const { db } = useDb();
  const router = useRouter();
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchAll(db, q), [db, q]);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Search">
        <div className="row" style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
          <Search size={17} />
          <input ref={inputRef} className="grow" style={{ border: 0, outline: 0, background: 'none', fontSize: 15 }}
            placeholder="Search customers, products, transactions…" value={q} onChange={e => setQ(e.target.value)} />
          <button className="icon-btn" onClick={onClose} aria-label="Close search"><X size={15} /></button>
        </div>
        <div style={{ maxHeight: 380, overflowY: 'auto' }}>
          {!q && <p className="muted small" style={{ padding: 16, margin: 0 }}>Type a name, product or transaction ID.</p>}
          {q && !results.length && <p className="muted small" style={{ padding: 16, margin: 0 }}>No matches for “{q}”.</p>}
          {results.map((r, i) => (
            <button key={i} className="list-row" style={{ width: '100%', border: 0, background: 'none', textAlign: 'left' }}
              onClick={() => { onClose(); router.push(r.href); }}>
              <span className="avatar">{r.type[0]}</span>
              <span className="grow truncate"><b className="small">{r.title}</b><span className="cell-sub">{r.sub}</span></span>
              <span className="badge">{r.type}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
