'use client';
import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useDb } from '@/lib/store';

export function PageHead({ title, subtitle, actions, eyebrow }: {
  title: string; subtitle?: string; actions?: React.ReactNode; eyebrow?: string;
}) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '', pad = false }: { children: React.ReactNode; className?: string; pad?: boolean }) {
  return <section className={`card ${pad ? 'card-pad' : ''} ${className}`}>{children}</section>;
}

export function Stat({ label, value, icon, tone = '', foot }: {
  label: string; value: string; icon: React.ReactNode; tone?: '' | 'blue' | 'warn' | 'danger'; foot?: React.ReactNode;
}) {
  return (
    <div className="card kpi">
      <div className="kpi-top"><span>{label}</span><span className={`kpi-icon ${tone}`}>{icon}</span></div>
      <div className="kpi-value">{value}</div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string;
  children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} tabIndex={-1}>
        <div className="modal-head">
          <div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog"><X size={16} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ open, onClose, onConfirm, title, body, danger, confirmLabel = 'Delete' }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: string;
  danger?: boolean; confirmLabel?: string;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<>
        <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
        <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => { onConfirm(); onClose(); }}>
          {confirmLabel}
        </button>
      </>}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="kpi-icon danger"><AlertTriangle size={16} /></span>
        <p style={{ margin: 0, color: 'var(--text-2)', fontSize: 13 }}>{body}</p>
      </div>
    </Modal>
  );
}

export function Empty({ icon, title, body, action }: {
  icon: React.ReactNode; title: string; body: string; action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function Field({ label, error, hint, children, style }: {
  label: string; error?: string; hint?: string; children: React.ReactNode; style?: React.CSSProperties;
}) {
  return (
    <div className="field" style={style}>
      <label>{label}</label>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

export function Toaster() {
  const { toasts } = useDb();
  if (!toasts.length) return null;
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.kind === 'error' ? 'error' : ''}`}>
          {t.kind === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: 'paid' | 'partial' | 'credit' }) {
  const map = { paid: ['ok', 'Paid'], partial: ['warn', 'Part-paid'], credit: ['danger', 'Credit'] } as const;
  const [tone, label] = map[status];
  return <span className={`badge ${tone}`}>{label}</span>;
}
