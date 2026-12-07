'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bot, Package, Send, Sparkles, Trash2, Users, Wallet } from 'lucide-react';
import { useDb } from '@/lib/store';
import {
  awaitingVoice, bestSellers, debits, kpis, lowStock, monthlyExpenseSplit, sales, series,
} from '@/lib/selectors';
import { naira, todayISO, uid } from '@/lib/format';
import type { Db } from '@/lib/types';
import { Card, Confirm, Field, PageHead } from '@/components/ui';

const STORAGE_KEY = 'tradesabi.chat.v1';

const SUGGESTIONS = [
  'How much did I sell today?',
  'Which customers owe me money?',
  'What are my best-selling products?',
  'Which products are running low?',
  'How much did I spend this month?',
  'How is my business performing?',
];

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  link?: { href: string; label: string };
  suggest?: boolean;
};

type Answer = { text: string; link?: { href: string; label: string }; suggest?: boolean };

const monthStart = () => `${todayISO().slice(0, 7)}-01`;
const todayKey = () => todayISO().slice(0, 10);

function answerFor(q: string, db: Db): Answer {
  const t = q.toLowerCase();
  const has = (...words: string[]) => words.some(w => t.includes(w));
  const from = monthStart();
  const today = todayKey();

  if (has('owe', 'owing', 'debt', 'debts', 'credit')) {
    const list = debits(db);
    const total = list.reduce((a, d) => a + d.balance, 0);
    if (!list.length) {
      return {
        text: 'Good news — no customer owes you money right now. Every recorded sale is fully paid.',
        link: { href: '/debts', label: 'Open debts' },
      };
    }
    const lines = list.slice(0, 5).map(d =>
      `• ${d.customerName} — ${naira(d.balance)}${d.overdue ? ' (overdue)' : ''}`);
    return {
      text: `${list.length} customer${list.length === 1 ? '' : 's'} owe you ${naira(total)} in total.\n\n${lines.join('\n')}${list.length > 5 ? `\n…and ${list.length - 5} more.` : ''}`,
      link: { href: '/debts', label: 'See all debts' },
    };
  }

  if (has('low stock', 'running low', 'restock', 'reorder', 'out of stock')) {
    const list = lowStock(db);
    if (!list.length) {
      return {
        text: 'No products are below their reorder level right now. Everything is comfortably stocked.',
        link: { href: '/products', label: 'Open products' },
      };
    }
    const lines = list.slice(0, 6).map(p => `• ${p.name} — ${p.stock} ${p.unit}${p.stock === 1 ? '' : 's'} left (reorder at ${p.lowStockAt})`);
    return {
      text: `${list.length} product${list.length === 1 ? ' is' : 's are'} running low:\n\n${lines.join('\n')}`,
      link: { href: '/products', label: 'Check stock' },
    };
  }

  if (has('best', 'top', 'popular') && has('product', 'selling', 'seller', 'sell')) {
    const top = bestSellers(db, from, today, 5);
    if (!top.length) {
      return {
        text: 'No sales recorded this month yet, so I cannot rank products. Once you record sales they will show up here.',
        link: { href: '/ledger?new=1', label: 'Record a sale' },
      };
    }
    const lines = top.map((p, i) => `${i + 1}. ${p.name} — ${p.qty} sold, ${naira(p.revenue)}`);
    return {
      text: `Your best-selling products this month:\n\n${lines.join('\n')}`,
      link: { href: '/reports', label: 'Open reports' },
    };
  }

  if (has('spent', 'spend', 'spending', 'expense', 'expenses', 'cost')) {
    const split = monthlyExpenseSplit(db);
    const total = split.reduce((a, s) => a + s.value, 0);
    if (!total) {
      return {
        text: 'You have not recorded any expenses this month.',
        link: { href: '/expenses?new=1', label: 'Add an expense' },
      };
    }
    const lines = split.slice(0, 5).map(s => `• ${s.name} — ${naira(s.value)}`);
    return {
      text: `You spent ${naira(total)} this month.\n\n${lines.join('\n')}`,
      link: { href: '/expenses', label: 'See expenses' },
    };
  }

  if (has('today') && has('sell', 'sold', 'sale', 'sales')) {
    const todays = sales(db).filter(s => s.date.slice(0, 10) === today);
    const total = todays.reduce((a, s) => a + s.amount, 0);
    const received = db.transactions
      .filter(p => p.kind === 'payment' && p.date.slice(0, 10) === today)
      .reduce((a, p) => a + p.amount, 0);
    if (!todays.length) {
      return {
        text: 'No sales are recorded for today yet.',
        link: { href: '/ledger?new=1', label: 'Record a sale' },
      };
    }
    return {
      text: `You sold ${naira(total)} today across ${todays.length} sale${todays.length === 1 ? '' : 's'}, and collected ${naira(received)} in payments.`,
      link: { href: '/ledger', label: 'Open ledger' },
    };
  }

  if (has('perform', 'performing', 'how is my business', 'summary', 'overview', 'how am i doing')) {
    const k = kpis(db, from, today);
    const week = series(db, 7).reduce((a, d) => a + d.sales, 0);
    return {
      text: `This month you sold ${naira(k.sales)} and received ${naira(k.received)}. ${naira(k.outstanding)} is still outstanding, expenses are ${naira(k.expenses)}, and gross profit is ${naira(k.grossProfit)}.\n\nOver the last 7 days you sold ${naira(week)}.`,
      link: { href: '/reports', label: 'Open reports' },
    };
  }

  return { text: fallbackSummary(db), suggest: true };
}

function fallbackSummary(db: Db) {
  const todays = sales(db).filter(s => s.date.slice(0, 10) === todayKey());
  const todayTotal = todays.reduce((a, s) => a + s.amount, 0);
  const owed = debits(db).reduce((a, d) => a + d.balance, 0);
  const low = lowStock(db).length;
  return `I could not match that to one of my reports. Here is where your business stands right now:\n\n• Sales today: ${naira(todayTotal)} (${todays.length} sale${todays.length === 1 ? '' : 's'})\n• Outstanding from customers: ${naira(owed)}\n• Products running low: ${low}\n\nTry one of the suggested questions below.`;
}

export default function AssistantPage() {
  const { db } = useDb();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [ready, setReady] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const from = monthStart();
  const today = todayKey();
  const month = useMemo(() => kpis(db, from, today), [db, from, today]);
  const owed = useMemo(() => debits(db).reduce((a, d) => a + d.balance, 0), [db]);
  const low = useMemo(() => lowStock(db), [db]);
  const voice = useMemo(() => awaitingVoice(db), [db]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setMessages(parsed.filter((m): m is ChatMessage =>
            !!m && typeof m === 'object'
            && (m as ChatMessage).role !== undefined
            && typeof (m as ChatMessage).text === 'string'));
        }
      }
    } catch { /* ignore corrupt storage */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages)); } catch { /* storage may be full or blocked */ }
  }, [messages, ready]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking]);

  useEffect(() => () => { timersRef.current.forEach(clearTimeout); }, []);

  function send(raw?: string) {
    const q = (raw ?? input).trim();
    if (!q || thinking) return;
    setInput('');
    setMessages(m => [...m, { id: uid('MSG'), role: 'user', text: q, at: new Date().toISOString() }]);
    setThinking(true);
    const delay = 600 + Math.floor(Math.random() * 300);
    const timer = setTimeout(() => {
      const res = answerFor(q, db);
      setMessages(m => [...m, {
        id: uid('MSG'), role: 'assistant', text: res.text, at: new Date().toISOString(),
        link: res.link, suggest: res.suggest,
      }]);
      setThinking(false);
    }, delay);
    timersRef.current.push(timer);
  }

  function clearChat() {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setThinking(false);
    setMessages([]);
    setInput('');
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }

  const last = messages[messages.length - 1];
  const showSuggestions = !messages.length || !!last?.suggest;

  return (
    <>
      <PageHead
        eyebrow="Ask about your books"
        title="AI assistant"
        subtitle="Ask a question in plain English. Answers are calculated from your own records."
        actions={<span className="badge info">Demo assistant — answers come from your local demo data, no external AI service is connected</span>}
      />

      <div className="grid grid-side">
        <Card>
          <div className="card-head">
            <div><h2>Conversation</h2><p>Nothing is sent outside this browser</p></div>
            <button className="btn btn-ghost btn-sm" onClick={() => setClearOpen(true)} disabled={!messages.length && !thinking}>
              <Trash2 size={14} /> Clear
            </button>
          </div>

          <div style={{ padding: '18px 18px 8px', maxHeight: '58vh', overflowY: 'auto' }}>
            {!messages.length && !thinking && (
              <div style={{ textAlign: 'center', padding: '26px 10px' }}>
                <span className="avatar round" style={{ width: 48, height: 48, margin: '0 auto 12px', background: 'var(--brand)', color: '#fff' }}>
                  <Bot size={24} />
                </span>
                <h3 style={{ fontSize: 17 }}>Ask me about your shop</h3>
                <p className="small muted" style={{ margin: '6px auto 18px', maxWidth: 380 }}>
                  I read your sales, debts, stock and expenses, then answer with naira figures.
                </p>
                <div className="chips" style={{ justifyContent: 'center' }}>
                  {SUGGESTIONS.map(s => (
                    <button key={s} className="chip" onClick={() => send(s)}>{s}</button>
                  ))}
                </div>
              </div>
            )}

            {messages.map(m => (
              <div key={m.id} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', gap: 9, marginBottom: 12 }}>
                {m.role === 'assistant' && (
                  <span className="avatar round" style={{ width: 30, height: 30, background: 'var(--brand)', color: '#fff', alignSelf: 'flex-end' }}>
                    <Bot size={15} />
                  </span>
                )}
                <div style={{
                  maxWidth: '82%', padding: '10px 13px', borderRadius: 12,
                  background: m.role === 'user' ? 'var(--brand)' : 'var(--surface-2)',
                  color: m.role === 'user' ? '#fff' : 'var(--text)',
                  border: m.role === 'user' ? '1px solid var(--brand)' : '1px solid var(--border)',
                  borderBottomRightRadius: m.role === 'user' ? 4 : 12,
                  borderBottomLeftRadius: m.role === 'assistant' ? 4 : 12,
                }}>
                  <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6 }}>{m.text}</div>
                  {m.link && (
                    <Link href={m.link.href} className="btn btn-secondary btn-sm" style={{ marginTop: 9 }}>
                      {m.link.label} <ArrowRight size={13} />
                    </Link>
                  )}
                </div>
              </div>
            ))}

            {thinking && (
              <div style={{ display: 'flex', gap: 9, marginBottom: 12 }}>
                <span className="avatar round" style={{ width: 30, height: 30, background: 'var(--brand)', color: '#fff', alignSelf: 'flex-end' }}>
                  <Bot size={15} />
                </span>
                <div className="row" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, borderBottomLeftRadius: 4, padding: '10px 13px' }}>
                  <span className="loader" />
                  <span className="small muted">Checking your books…</span>
                </div>
              </div>
            )}

            {showSuggestions && !!messages.length && (
              <div className="chips" style={{ margin: '4px 0 8px 39px' }}>
                {SUGGESTIONS.slice(0, 4).map(s => (
                  <button key={s} className="chip" onClick={() => send(s)} disabled={thinking}>{s}</button>
                ))}
              </div>
            )}

            <div ref={endRef} />
          </div>

          <div style={{
            position: 'sticky', bottom: 0, background: 'var(--surface)',
            borderTop: '1px solid var(--border)', padding: '12px 16px',
            borderBottomLeftRadius: 12, borderBottomRightRadius: 12,
          }}>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <Field label="Your question" style={{ flex: 1, marginBottom: 0 }}>
                <textarea
                  className="textarea"
                  style={{ minHeight: 42, maxHeight: 130 }}
                  rows={1}
                  placeholder="Ask about sales, debts, stock or expenses…"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
                  }}
                />
              </Field>
              <button className="btn btn-primary" onClick={() => send()} disabled={!input.trim() || thinking} aria-label="Send question">
                <Send size={15} /> Send
              </button>
            </div>
            <span className="tiny muted">Enter to send · Shift + Enter for a new line</span>
          </div>
        </Card>

        <div className="stack">
          <Card pad>
            <div className="card-head" style={{ padding: '0 0 12px', borderBottom: 0 }}>
              <div><h2>Live snapshot</h2><p>From your demo records</p></div>
              <span className="badge ok">Live</span>
            </div>
            <div className="stack" style={{ gap: 10 }}>
              <Link href="/ledger" className="list-row" style={{ padding: '10px 0' }}>
                <span className="kpi-icon"><Wallet size={14} /></span>
                <span className="grow"><b className="small">Sales this month</b><span className="cell-sub">{naira(month.sales)}</span></span>
                <ArrowRight size={14} />
              </Link>
              <Link href="/debts" className="list-row" style={{ padding: '10px 0' }}>
                <span className="kpi-icon warn"><Users size={14} /></span>
                <span className="grow"><b className="small">Outstanding</b><span className="cell-sub">{naira(owed)}</span></span>
                <ArrowRight size={14} />
              </Link>
              <Link href="/products" className="list-row" style={{ padding: '10px 0' }}>
                <span className="kpi-icon danger"><Package size={14} /></span>
                <span className="grow"><b className="small">Low stock</b><span className="cell-sub">{low.length} product{low.length === 1 ? '' : 's'} to reorder</span></span>
                <ArrowRight size={14} />
              </Link>
              <Link href="/voice" className="list-row" style={{ padding: '10px 0' }}>
                <span className="kpi-icon blue"><Sparkles size={14} /></span>
                <span className="grow"><b className="small">Voice notes to review</b><span className="cell-sub">{voice.length} awaiting confirmation</span></span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </Card>

          <Card pad>
            <h3 style={{ fontSize: 14 }}>How this works</h3>
            <p className="small muted" style={{ margin: '6px 0 0' }}>
              Questions are matched to local reports — sales, debts, stock, expenses and best sellers. There is no live AI service, so unusual questions fall back to a business summary.
            </p>
          </Card>
        </div>
      </div>

      <Confirm
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={clearChat}
        title="Clear this conversation?"
        body="All messages will be deleted from this browser. Your business records are not affected."
        danger
        confirmLabel="Clear conversation"
      />
    </>
  );
}
