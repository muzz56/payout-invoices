export const STAGES = [
  'pitched',
  'negotiating',
  'contracted',
  'delivered',
  'invoiced',
  'paid',
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  pitched: 'Pitched',
  negotiating: 'Negotiating',
  contracted: 'Contracted',
  delivered: 'Delivered',
  invoiced: 'Invoiced',
  paid: 'Paid',
};

export type Currency = 'USD' | 'CAD';
export const CURRENCIES: Currency[] = ['USD', 'CAD'];

export type Terms = 15 | 30 | 45;
export const TERMS: Terms[] = [15, 30, 45];

export const PLATFORMS = [
  'TikTok',
  'Instagram',
  'YouTube',
  'Twitch',
  'X',
  'Podcast',
  'Newsletter',
  'Blog',
  'Other',
] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface Deliverable {
  id: string;
  qty: number;
  platform: Platform;
  /** e.g. "60s video", "Story set", "Dedicated video" */
  format: string;
  /** price per unit */
  rate: number;
}

export interface Deal {
  id: string;
  brand: string;
  campaign: string;
  contactName: string;
  contactEmail: string;
  stage: Stage;
  /** position within its column */
  order: number;
  currency: Currency;
  deliverables: Deliverable[];
  /** e.g. "Organic only", "Paid social whitelisting" */
  usageRights: string;
  usageDays: number;
  usageFee: number;
  exclusivityCategory: string;
  exclusivityDays: number;
  exclusivityFee: number;
  agencyFeePct: number;
  /** ISO date the content is due to go live */
  dueDate: string;
  notes: string;
  createdAt: string;
}

export interface LineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
}

export type InvoiceStatus = 'draft' | 'sent' | 'paid';
export type DerivedStatus = InvoiceStatus | 'overdue';

export interface Invoice {
  id: string;
  number: string;
  dealId: string | null;
  billToName: string;
  billToEmail: string;
  billToAddress: string;
  issueDate: string;
  terms: Terms;
  currency: Currency;
  /** client PO / reference number shown on the invoice */
  poNumber: string;
  lineItems: LineItem[];
  taxLabel: string;
  taxPct: number;
  discountType: 'pct' | 'flat';
  discountValue: number;
  notes: string;
  status: InvoiceStatus;
  sentAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface Profile {
  name: string;
  business: string;
  email: string;
  address: string;
  logoDataUrl: string | null;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  defaultCurrency: Currency;
  defaultTerms: Terms;
  defaultTaxLabel: string;
  defaultTaxPct: number;
  paymentInstructions: string;
  /** e.g. EIN, GST/HST number; shown under your address */
  taxId: string;
  /** standard terms printed on every invoice */
  invoiceTerms: string;
  reportingCurrency: Currency;
  /** how many CAD one USD buys; used only for dashboard roll-ups */
  cadPerUsd: number;
}

export interface AppData {
  deals: Deal[];
  invoices: Invoice[];
  profile: Profile;
}
