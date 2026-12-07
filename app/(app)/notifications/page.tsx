'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Banknote, Bell, CheckCheck, HandCoins, Info, Mic, Package, Trash2,
} from 'lucide-react';
import { useDb } from '@/lib/store';
import { timeAgo } from '@/lib/format';
import type { Notification } from '@/lib/types';
import { Card, Confirm, Empty, PageHead } from '@/components/ui';

const ICONS: Record<Notification['type'], React.ElementType> = {
  stock: Package,
  debt: HandCoins,
  payment: Banknote,
  voice: Mic,
  system: Info,
};

const LINKS: Record<Notification['type'], string> = {
  stock: '/products',
  debt: '/debts',
  payment: '/ledger',
  voice: '/voice',
  system: '/',
};

const TONES: Record<Notification['type'], string> = {
  stock: 'danger',
  debt: 'warn',
  payment: '',
  voice: 'blue',
  system: 'blue',
};

export default function NotificationsPage() {
  const { db, actions } = useDb();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const sorted = useMemo(
    () => [...db.notifications].sort((a, b) => +new Date(b.at) - +new Date(a.at)),
    [db.notifications],
  );
  const unread = db.notifications.filter(n => !n.read).length;
  const shown = filter === 'unread' ? sorted.filter(n => !n.read) : sorted;

  const markAll = () => {
    actions.readAllNotifications();
    actions.toast('All notifications marked as read');
  };

  const clearAll = () => {
    actions.clearNotifications();
    actions.toast('Notifications cleared');
  };

  return (
    <>
      <PageHead
        eyebrow={unread ? `${unread} unread` : 'All caught up'}
        title="Notifications"
        subtitle="Stock alerts, debts, payments and voice notes — everything that needs your attention."
        actions={<>
          <button className="btn btn-secondary" onClick={markAll} disabled={!unread}>
            <CheckCheck size={15} /> Mark all as read
          </button>
          <button className="btn btn-danger" onClick={() => setConfirmClear(true)} disabled={!db.notifications.length}>
            <Trash2 size={15} /> Clear all
          </button>
        </>}
      />

      <Card>
        <div className="tabs" style={{ padding: '0 8px', margin: 0 }}>
          {([['all', 'All'], ['unread', `Unread${unread ? ` (${unread})` : ''}`]] as const).map(([v, label]) => (
            <button key={v} className={`tab ${filter === v ? 'active' : ''}`}
              onClick={() => setFilter(v)} aria-pressed={filter === v}>
              {label}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <Empty
            icon={<Bell size={20} />}
            title={filter === 'unread' ? 'No unread notifications' : 'Nothing here yet'}
            body={filter === 'unread'
              ? 'You have read everything. Switch to All to see your history.'
              : 'Notifications about stock, debts, payments and voice notes will appear here.'}
            action={filter === 'unread'
              ? <button className="btn btn-secondary btn-sm" onClick={() => setFilter('all')}>View all</button>
              : undefined}
          />
        ) : (
          <div>
            {shown.map(n => {
              const Icon = ICONS[n.type];
              return (
                <Link
                  key={n.id}
                  href={LINKS[n.type]}
                  className="list-row"
                  onClick={() => actions.readNotification(n.id)}
                  style={{ alignItems: 'flex-start', background: n.read ? undefined : 'var(--surface-2)' }}
                >
                  <span className={`kpi-icon ${TONES[n.type]}`}><Icon size={15} /></span>
                  <span className="grow">
                    <span className="row" style={{ gap: 7 }}>
                      <b className="small">{n.title}</b>
                      {!n.read && (
                        <span aria-label="Unread" style={{
                          width: 7, height: 7, borderRadius: '50%', background: 'var(--brand)', flexShrink: 0,
                        }} />
                      )}
                    </span>
                    <span className="cell-sub" style={{ whiteSpace: 'normal', lineHeight: 1.5 }}>{n.body}</span>
                  </span>
                  <span className="tiny muted" style={{ whiteSpace: 'nowrap', paddingTop: 2 }}>{timeAgo(n.at)}</span>
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      <Confirm
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clearAll}
        title="Clear all notifications?"
        body="This removes every notification from your workspace. It cannot be undone, and it does not affect your ledger or stock."
        danger
        confirmLabel="Clear all"
      />
    </>
  );
}
