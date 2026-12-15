import type { Currency, Deal, DerivedStatus, Invoice, LineItem, Profile } from '../types';
import { addDays, diffDays, formatDate, money, round2, todayISO, uid } from './format';

/* ---------- deals ---------- */

export function deliverableLabel(d: { qty: number; platform: string; format: string }) {
  return `${d.qty}× ${d.platform}${d.format ? ` ${d.format}` : ''}`;
}

export function dealGross(deal: Deal) {
  const deliverables = deal.deliverables.reduce((s, d) => s + d.qty * d.rate, 0);
  return round2(deliverables + (deal.usageFee || 0) + (deal.exclusivityFee || 0));
}

export function dealNet(deal: Deal) {
  const gross = dealGross(deal);
  return round2(gross - (gross * (deal.agencyFeePct || 0)) / 100);
}

/** Days left in the exclusivity window measured from the go-live date; null if none. */
export function exclusivityEnds(deal: Deal) {
  if (!deal.exclusivityDays || !deal.dueDate) return null;
  return addDays(deal.dueDate, deal.exclusivityDays);
}

/* ---------- invoices ---------- */

export interface Totals {
  subtotal: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
}

export function lineTotal(li: LineItem) {
  return round2((li.qty || 0) * (li.unitPrice || 0));
}

export function invoiceTotals(inv: Pick<Invoice, 'lineItems' | 'discountType' | 'discountValue' | 'taxPct'>): Totals {
  const subtotal = round2(inv.lineItems.reduce((s, li) => s + lineTotal(li), 0));
  const rawDiscount =
    inv.discountType === 'pct' ? (subtotal * (inv.discountValue || 0)) / 100 : inv.discountValue || 0;
  const discount = round2(Math.min(Math.max(rawDiscount, 0), subtotal));
  const taxable = round2(subtotal - discount);
  const tax = round2((taxable * (inv.taxPct || 0)) / 100);
  return { subtotal, discount, taxable, tax, total: round2(taxable + tax) };
}

export function dueDate(inv: Pick<Invoice, 'issueDate' | 'terms'>) {
  return addDays(inv.issueDate, inv.terms);
}

export function derivedStatus(inv: Invoice, today = todayISO()): DerivedStatus {
  if (inv.status === 'sent' && diffDays(dueDate(inv), today) > 0) return 'overdue';
  return inv.status;
}

/** Days since issue for unpaid invoices; days it took to get paid for paid ones. */
export function daysOutstanding(inv: Invoice, today = todayISO()) {
  if (inv.status === 'paid' && inv.paidAt) return Math.max(0, diffDays(inv.issueDate, inv.paidAt));
  return Math.max(0, diffDays(inv.issueDate, today));
}

export function daysOverdue(inv: Invoice, today = todayISO()) {
  return Math.max(0, diffDays(dueDate(inv), today));
}

export function formatInvoiceNumber(prefix: string, seq: number, year = new Date().getFullYear()) {
  const p = prefix.trim();
  return `${p ? `${p}-` : ''}${year}-${String(seq).padStart(3, '0')}`;
}

export function blankInvoice(profile: Profile, number: string): Invoice {
  return {
    id: uid(),
    number,
    dealId: null,
    billToName: '',
    billToEmail: '',
    billToAddress: '',
    issueDate: todayISO(),
    terms: profile.defaultTerms,
    currency: profile.defaultCurrency,
    poNumber: '',
    lineItems: [{ id: uid(), description: '', qty: 1, unitPrice: 0 }],
    taxLabel: profile.defaultTaxLabel,
    taxPct: profile.defaultTaxPct,
    discountType: 'pct',
    discountValue: 0,
    notes: '',
    status: 'draft',
    sentAt: null,
    paidAt: null,
    createdAt: new Date().toISOString(),
  };
}

export function invoiceFromDeal(deal: Deal, profile: Profile, number: string): Invoice {
  const items: LineItem[] = deal.deliverables.map((d) => ({
    id: uid(),
    description: `${deliverableLabel({ ...d, qty: 1 }).replace(/^1× /, '')}${deal.campaign ? ` · ${deal.campaign}` : ''}`,
    qty: d.qty,
    unitPrice: d.rate,
  }));
  if (deal.usageFee > 0) {
    items.push({
      id: uid(),
      description: `Usage rights: ${deal.usageRights || 'licensed use'}${deal.usageDays ? `, ${deal.usageDays} days` : ''}`,
      qty: 1,
      unitPrice: deal.usageFee,
    });
  }
  if (deal.exclusivityFee > 0) {
    items.push({
      id: uid(),
      description: `Exclusivity${deal.exclusivityCategory ? ` (${deal.exclusivityCategory})` : ''}${deal.exclusivityDays ? `, ${deal.exclusivityDays} days` : ''}`,
      qty: 1,
      unitPrice: deal.exclusivityFee,
    });
  }
  const base = blankInvoice(profile, number);
  return {
    ...base,
    dealId: deal.id,
    billToName: deal.brand,
    billToEmail: deal.contactEmail,
    billToAddress: deal.contactName ? `Attn: ${deal.contactName}` : '',
    currency: deal.currency,
    lineItems: items.length ? items : base.lineItems,
  };
}

/* ---------- currency roll-ups ---------- */

export function convert(amount: number, from: Currency, to: Currency, cadPerUsd: number) {
  if (from === to) return amount;
  const rate = cadPerUsd > 0 ? cadPerUsd : 1;
  return from === 'USD' ? amount * rate : amount / rate;
}

/* ---------- reminder copy ---------- */

export function reminderText(inv: Invoice, profile: Profile, today = todayISO()) {
  const { total } = invoiceTotals(inv);
  const due = dueDate(inv);
  const late = daysOverdue(inv, today);
  const greeting = inv.billToName ? `Hi ${inv.billToName} team,` : 'Hi there,';
  const signer = profile.name || profile.business || 'Thanks';
  const amount = money(total, inv.currency);
  const timing =
    late > 0
      ? `It was due on ${formatDate(due)} (${late} ${late === 1 ? 'day' : 'days'} ago), so I wanted to make sure it didn't get lost in an inbox.`
      : `It's due on ${formatDate(due)}, so this is just a friendly heads-up.`;
  const lines = [
    `Subject: Friendly reminder: invoice ${inv.number} (${amount})`,
    '',
    greeting,
    '',
    `Hope the campaign is going well! I'm following up on invoice ${inv.number} for ${amount}, sent on ${formatDate(inv.issueDate)}. ${timing}`,
    '',
    profile.paymentInstructions ? `Payment details:\n${profile.paymentInstructions}\n` : '',
    "If it's already on its way, thank you, and please ignore this note. If anything is needed from my side (a W-9, a PO number, a different format), just let me know.",
    '',
    'Thanks so much,',
    signer,
  ];
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}
