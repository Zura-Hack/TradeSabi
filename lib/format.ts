export function naira(n: number, opts: { format?: 'symbol' | 'code' } = {}): string {
  const v = Math.round(n || 0);
  const sign = v < 0 ? '-' : '';
  const body = Math.abs(v).toLocaleString('en-NG');
  return opts.format === 'code' ? `${sign}NGN ${body}` : `${sign}₦${body}`;
}

export function shortNaira(n: number): string {
  const v = Math.abs(n);
  if (v >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1)}m`;
  if (v >= 1_000) return `₦${Math.round(n / 1_000)}k`;
  return `₦${Math.round(n)}`;
}

export function fmtDate(iso: string, format: 'dmy' | 'mdy' | 'iso' = 'dmy'): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  if (format === 'iso') return `${d.getFullYear()}-${mm}-${dd}`;
  return format === 'mdy' ? `${mm}/${dd}/${d.getFullYear()}` : `${dd}/${mm}/${d.getFullYear()}`;
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return `${fmtDate(iso)} · ${d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}`;
}

export function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(iso);
}

export const todayISO = () => new Date().toISOString();
export const dayKey = (iso: string) => iso.slice(0, 10);
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
};
export const startOfDay = (iso: string) => iso.slice(0, 10);
export const sameDay = (a: string, b: string) => a.slice(0, 10) === b.slice(0, 10);

export function inRange(iso: string, from?: string, to?: string): boolean {
  const d = dayKey(iso);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function csv(rows: (string | number)[][]): string {
  return rows
    .map(r => r.map(c => {
      const s = String(c ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(','))
    .join('\r\n');
}

export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();

export const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round((a / b) * 100));
// % change vs previous period; 0 when there is no previous period to compare
export const growth = (a: number, b: number) => (b === 0 ? 0 : Math.round(((a - b) / b) * 100));
