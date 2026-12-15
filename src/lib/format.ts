import type { Currency } from '../types';

const moneyCache = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: Currency, compact: boolean) {
  const key = `${currency}-${compact}`;
  let f = moneyCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : 2,
      minimumFractionDigits: compact ? 0 : 2,
    });
    moneyCache.set(key, f);
  }
  return f;
}

/** "$1,250.00 CAD": the code suffix keeps USD and CAD unambiguous. */
export function money(amount: number, currency: Currency, opts: { compact?: boolean; code?: boolean } = {}) {
  const s = moneyFormatter(currency, !!opts.compact).format(round2(amount));
  return opts.code === false ? s : `${s} ${currency}`;
}

export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function pct(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}

/* ---------- dates (all YYYY-MM-DD in local time) ---------- */

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function todayISO() {
  return toISODate(new Date());
}

export function addDays(iso: string, days: number) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** whole days from a to b (b - a) */
export function diffDays(a: string, b: string) {
  const ms = parseISODate(b).getTime() - parseISODate(a).getTime();
  return Math.round(ms / 86_400_000);
}

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });

export function formatDate(iso: string | null | undefined, short = false) {
  if (!iso) return '—';
  return (short ? shortFmt : dateFmt).format(parseISODate(iso));
}

const rtf = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });

/** "today", "tomorrow", "in 12 days", "3 days ago" for a date relative to today. */
export function relativeDay(iso: string, today = todayISO()) {
  const d = diffDays(today, iso);
  if (Math.abs(d) >= 60) return formatDate(iso, true);
  return rtf.format(d, 'day');
}

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}

export function monthLabel(key: string) {
  return monthFmt.format(parseISODate(`${key}-01`));
}

export function isValidISODate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseISODate(s).getTime());
}

export function uid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function plural(n: number, word: string, pluralWord = `${word}s`) {
  return `${n} ${n === 1 ? word : pluralWord}`;
}
