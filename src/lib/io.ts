import type { AppData, Currency, Deal, Deliverable, Invoice, LineItem, Platform, Profile, Stage, Terms } from '../types';
import { CURRENCIES, PLATFORMS, STAGES, TERMS } from '../types';
import { dealGross, dealNet, dueDate, invoiceTotals } from './calc';
import { isValidISODate, todayISO, uid } from './format';
import { DEFAULT_PROFILE } from './sample';

/* ---------- coercion helpers (imports are untrusted) ---------- */

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '');
const num = (v: unknown, min = 0, max = 1e9) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : min;
};
const oneOf = <T extends string | number>(v: unknown, options: readonly T[], fallback: T): T => {
  const match = options.find((o) => String(o).toLowerCase() === String(v).toLowerCase());
  return match ?? fallback;
};
const date = (v: unknown, fallback: string | null) => (isValidISODate(v) ? v : fallback);

function sanitizeDeliverable(v: unknown): Deliverable | null {
  if (!isObj(v)) return null;
  return {
    id: str(v.id, 100) || uid(),
    qty: num(v.qty, 0, 10_000),
    platform: oneOf<Platform>(v.platform, PLATFORMS, 'Other'),
    format: str(v.format, 200),
    rate: num(v.rate),
  };
}

export function sanitizeDeal(v: unknown): Deal | null {
  if (!isObj(v) || !str(v.brand)) return null;
  return {
    id: str(v.id, 100) || uid(),
    brand: str(v.brand, 200),
    campaign: str(v.campaign, 200),
    contactName: str(v.contactName, 200),
    contactEmail: str(v.contactEmail, 200),
    stage: oneOf<Stage>(v.stage, STAGES, 'pitched'),
    order: num(v.order, 0, 100_000),
    currency: oneOf<Currency>(v.currency, CURRENCIES, 'USD'),
    deliverables: (Array.isArray(v.deliverables) ? v.deliverables : [])
      .map(sanitizeDeliverable)
      .filter((d): d is Deliverable => !!d),
    usageRights: str(v.usageRights, 200),
    usageDays: num(v.usageDays, 0, 10_000),
    usageFee: num(v.usageFee),
    exclusivityCategory: str(v.exclusivityCategory, 200),
    exclusivityDays: num(v.exclusivityDays, 0, 10_000),
    exclusivityFee: num(v.exclusivityFee),
    agencyFeePct: num(v.agencyFeePct, 0, 100),
    dueDate: date(v.dueDate, todayISO())!,
    notes: str(v.notes, 5000),
    createdAt: str(v.createdAt, 40) || new Date().toISOString(),
  };
}

function sanitizeLineItem(v: unknown): LineItem | null {
  if (!isObj(v)) return null;
  return {
    id: str(v.id, 100) || uid(),
    description: str(v.description, 500),
    qty: num(v.qty, 0, 1e6),
    unitPrice: num(v.unitPrice, -1e9),
  };
}

export function sanitizeInvoice(v: unknown): Invoice | null {
  if (!isObj(v) || !str(v.number)) return null;
  const status = oneOf(v.status, ['draft', 'sent', 'paid'] as const, 'draft');
  const issueDate = date(v.issueDate, todayISO())!;
  return {
    id: str(v.id, 100) || uid(),
    number: str(v.number, 60),
    dealId: str(v.dealId, 100) || null,
    billToName: str(v.billToName, 200),
    billToEmail: str(v.billToEmail, 200),
    billToAddress: str(v.billToAddress, 1000),
    issueDate,
    terms: oneOf<Terms>(Number(v.terms) as Terms, TERMS, 30),
    currency: oneOf<Currency>(v.currency, CURRENCIES, 'USD'),
    poNumber: str(v.poNumber, 60),
    lineItems: (Array.isArray(v.lineItems) ? v.lineItems : [])
      .map(sanitizeLineItem)
      .filter((l): l is LineItem => !!l),
    taxLabel: str(v.taxLabel, 40) || 'Tax',
    taxPct: num(v.taxPct, 0, 100),
    discountType: v.discountType === 'flat' ? 'flat' : 'pct',
    discountValue: num(v.discountValue),
    notes: str(v.notes, 5000),
    status,
    sentAt: date(v.sentAt, status === 'draft' ? null : issueDate),
    paidAt: date(v.paidAt, status === 'paid' ? issueDate : null),
    createdAt: str(v.createdAt, 40) || new Date().toISOString(),
  };
}

export function sanitizeProfile(v: unknown): Profile {
  if (!isObj(v)) return { ...DEFAULT_PROFILE };
  const logo = str(v.logoDataUrl, 3_000_000);
  return {
    name: str(v.name, 200),
    business: str(v.business, 200),
    email: str(v.email, 200),
    address: str(v.address, 1000),
    logoDataUrl: /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/.test(logo) ? logo : null,
    invoicePrefix: str(v.invoicePrefix, 12),
    nextInvoiceSeq: Math.round(num(v.nextInvoiceSeq, 1, 1e6)),
    defaultCurrency: oneOf<Currency>(v.defaultCurrency, CURRENCIES, 'USD'),
    defaultTerms: oneOf<Terms>(Number(v.defaultTerms) as Terms, TERMS, 30),
    defaultTaxLabel: str(v.defaultTaxLabel, 40) || 'Tax',
    defaultTaxPct: num(v.defaultTaxPct, 0, 100),
    paymentInstructions: str(v.paymentInstructions, 2000),
    taxId: str(v.taxId, 60),
    invoiceTerms: str(v.invoiceTerms, 2000) || DEFAULT_PROFILE.invoiceTerms,
    reportingCurrency: oneOf<Currency>(v.reportingCurrency, CURRENCIES, 'USD'),
    cadPerUsd: num(v.cadPerUsd, 0.01, 100) || 1.37,
  };
}

/* ---------- JSON ---------- */

export function exportJSON(data: AppData) {
  return JSON.stringify({ app: 'payout', version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2);
}

export function parseJSON(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  if (!isObj(raw) || (!Array.isArray(raw.deals) && !Array.isArray(raw.invoices))) {
    throw new Error("That JSON doesn't look like a Payout export (no deals or invoices found).");
  }
  return {
    deals: (Array.isArray(raw.deals) ? raw.deals : []).map(sanitizeDeal).filter((d): d is Deal => !!d),
    invoices: (Array.isArray(raw.invoices) ? raw.invoices : []).map(sanitizeInvoice).filter((i): i is Invoice => !!i),
    profile: sanitizeProfile(raw.profile),
  };
}

/* ---------- CSV ---------- */

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? '' : String(v);
  // guard against spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCSV(header: string[], rows: unknown[][]) {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

const DEAL_HEADER = [
  'id', 'brand', 'campaign', 'contact_name', 'contact_email', 'stage', 'currency', 'deliverables',
  'usage_rights', 'usage_days', 'usage_fee', 'exclusivity_category', 'exclusivity_days', 'exclusivity_fee',
  'agency_fee_pct', 'go_live_date', 'gross', 'net_after_agency', 'notes',
];

const INVOICE_HEADER = [
  'invoice_id', 'invoice_number', 'deal_id', 'status', 'bill_to_name', 'bill_to_email', 'bill_to_address',
  'issue_date', 'terms_days', 'due_date', 'po_number', 'currency', 'tax_label', 'tax_pct', 'discount_type', 'discount_value',
  'sent_at', 'paid_at', 'notes', 'item_description', 'item_qty', 'item_unit_price', 'invoice_total',
];

/** deliverables as "qty|platform|format|rate; ..." so the CSV can round-trip */
const packDeliverables = (ds: Deliverable[]) =>
  ds.map((d) => [d.qty, d.platform, d.format.replace(/[|;]/g, ' '), d.rate].join('|')).join('; ');

const unpackDeliverables = (s: string): Deliverable[] =>
  s
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [qty, platform, format, rate] = part.split('|');
      return sanitizeDeliverable({ qty, platform, format, rate })!;
    });

export function dealsCSV(deals: Deal[]) {
  return toCSV(
    DEAL_HEADER,
    deals.map((d) => [
      d.id, d.brand, d.campaign, d.contactName, d.contactEmail, d.stage, d.currency, packDeliverables(d.deliverables),
      d.usageRights, d.usageDays, d.usageFee, d.exclusivityCategory, d.exclusivityDays, d.exclusivityFee,
      d.agencyFeePct, d.dueDate, dealGross(d), dealNet(d), d.notes,
    ]),
  );
}

export function invoicesCSV(invoices: Invoice[]) {
  const rows: unknown[][] = [];
  for (const inv of invoices) {
    const total = invoiceTotals(inv).total;
    const items = inv.lineItems.length ? inv.lineItems : [{ description: '', qty: '', unitPrice: '' }];
    for (const li of items) {
      rows.push([
        inv.id, inv.number, inv.dealId ?? '', inv.status, inv.billToName, inv.billToEmail, inv.billToAddress,
        inv.issueDate, inv.terms, dueDate(inv), inv.poNumber, inv.currency, inv.taxLabel, inv.taxPct, inv.discountType,
        inv.discountValue, inv.sentAt ?? '', inv.paidAt ?? '', inv.notes, li.description, li.qty, li.unitPrice, total,
      ]);
    }
  }
  return toCSV(INVOICE_HEADER, rows);
}

export type CSVImport = { kind: 'deals'; deals: Deal[] } | { kind: 'invoices'; invoices: Invoice[] };

export function parseImportCSV(text: string): CSVImport {
  const rows = parseCSV(text);
  const header = rows.shift()?.map((h) => h.trim().toLowerCase());
  if (!header) throw new Error('That CSV is empty.');
  const records = rows.map((r) => Object.fromEntries(header.map((h, i) => [h, unguard(r[i] ?? '')])));

  if (header.includes('invoice_number')) {
    const byKey = new Map<string, Raw & { lineItems: unknown[] }>();
    for (const r of records) {
      const key = r.invoice_id || r.invoice_number;
      if (!key) continue;
      let inv = byKey.get(key);
      if (!inv) {
        inv = {
          id: r.invoice_id, number: r.invoice_number, dealId: r.deal_id, status: r.status,
          billToName: r.bill_to_name, billToEmail: r.bill_to_email, billToAddress: r.bill_to_address,
          issueDate: r.issue_date, terms: r.terms_days, poNumber: r.po_number, currency: r.currency, taxLabel: r.tax_label,
          taxPct: r.tax_pct, discountType: r.discount_type, discountValue: r.discount_value,
          sentAt: r.sent_at, paidAt: r.paid_at, notes: r.notes, lineItems: [],
        };
        byKey.set(key, inv);
      }
      if (r.item_description || r.item_unit_price) {
        inv.lineItems.push({ description: r.item_description, qty: r.item_qty || 1, unitPrice: r.item_unit_price });
      }
    }
    const invoices = [...byKey.values()].map(sanitizeInvoice).filter((i): i is Invoice => !!i);
    if (!invoices.length) throw new Error('No invoices found in that CSV.');
    return { kind: 'invoices', invoices };
  }

  if (header.includes('brand')) {
    const deals = records
      .map((r) =>
        sanitizeDeal({
          id: r.id, brand: r.brand, campaign: r.campaign, contactName: r.contact_name, contactEmail: r.contact_email,
          stage: r.stage, currency: r.currency, deliverables: [], usageRights: r.usage_rights, usageDays: r.usage_days,
          usageFee: r.usage_fee, exclusivityCategory: r.exclusivity_category, exclusivityDays: r.exclusivity_days,
          exclusivityFee: r.exclusivity_fee, agencyFeePct: r.agency_fee_pct, dueDate: r.go_live_date, notes: r.notes,
          order: 9999,
        }),
      )
      .map((d, i) => (d ? { ...d, deliverables: unpackDeliverables(records[i]?.deliverables ?? '') } : null))
      .filter((d): d is Deal => !!d);
    if (!deals.length) throw new Error('No deals found in that CSV.');
    return { kind: 'deals', deals };
  }

  throw new Error('Unrecognized CSV. Use a deals or invoices CSV exported from Payout.');
}

/* ---------- browser helpers ---------- */

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
