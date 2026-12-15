import type { AppData, Currency, Deal, Deliverable, Invoice, Platform, Profile, Stage, Terms } from '../types';
import { invoiceFromDeal, formatInvoiceNumber } from './calc';
import { addDays, todayISO, uid } from './format';

/*
 * Every name, company, email and figure here is made up for demo purposes.
 * Dates are generated relative to today so overdue badges and charts always look current.
 */

export const DEFAULT_PROFILE: Profile = {
  name: '',
  business: '',
  email: '',
  address: '',
  logoDataUrl: null,
  invoicePrefix: 'INV',
  nextInvoiceSeq: 1,
  defaultCurrency: 'USD',
  defaultTerms: 30,
  defaultTaxLabel: 'Tax',
  defaultTaxPct: 0,
  paymentInstructions: '',
  taxId: '',
  invoiceTerms:
    'Please include the invoice number with your payment. Usage rights are licensed as listed above, starting on the go-live date; extensions and additional usage are quoted separately.',
  reportingCurrency: 'USD',
  cadPerUsd: 1.37,
};

const SAMPLE_PROFILE: Profile = {
  ...DEFAULT_PROFILE,
  name: 'Rae Okafor',
  business: 'Rae Makes Things LLC',
  email: 'billing@raemakesthings.example',
  address: '2210 SE Juniper St, Studio 4\nPortland, OR 97214',
  invoicePrefix: 'RMT',
  defaultTerms: 30,
  paymentInstructions:
    'ACH or wire to Rae Makes Things LLC\nBank details are on the vendor form your AP team has on file\nRemittance advice: billing@raemakesthings.example',
  cadPerUsd: 1.37,
};

type D = [qty: number, platform: Platform, format: string, rate: number];

interface Spec {
  brand: string;
  campaign: string;
  contact: string;
  email: string;
  stage: Stage;
  currency?: Currency;
  items: D[];
  usage?: [rights: string, days: number, fee: number];
  excl?: [category: string, days: number, fee: number];
  agency?: number;
  /** go-live date relative to today */
  live: number;
  /** invoice issued N days ago */
  issued?: number;
  terms?: Terms;
  /** paid N days after issue */
  paidAfter?: number;
  /** invoice exists but is still a draft */
  draft?: boolean;
  po?: string;
  invoiceNote?: string;
  notes?: string;
}

const SPECS: Spec[] = [
  // ---- paid history (drives the dashboard) ----
  { brand: 'Lumen Oat Co.', campaign: 'Spring breakfast drop', contact: 'Priya Shah', email: 'creators@lumenoat.example', stage: 'paid', items: [[1, 'TikTok', '60s video', 1800], [2, 'Instagram', 'Story set', 350]], usage: ['Organic + brand reposts', 60, 400], live: -300, issued: 298, paidAfter: 24 },
  { po: 'NB-4471', brand: 'Northbeam Audio', campaign: 'Studio headphones launch', contact: 'Marcus Lee', email: 'partners@northbeam.example', stage: 'paid', items: [[1, 'YouTube', 'dedicated review', 4200]], usage: ['Paid social whitelisting', 90, 1200], excl: ['Consumer audio', 30, 800], agency: 15, live: -270, issued: 266, terms: 45, paidAfter: 52 },
  { brand: 'Fernway Outdoor', campaign: 'Trail kit series', contact: 'Jo Alvarez', email: 'influence@fernway.example', stage: 'paid', currency: 'CAD', items: [[3, 'Instagram', 'Reel', 1100]], live: -240, issued: 236, paidAfter: 31 },
  { brand: 'Pixelvale Games', campaign: 'Cozy farm sim launch stream', contact: 'Dana Whitfield', email: 'creators@pixelvale.example', stage: 'paid', items: [[1, 'Twitch', '2h sponsored stream', 2500], [1, 'X', 'Launch post', 300]], live: -210, issued: 205, terms: 15, paidAfter: 12 },
  { brand: 'Lumen Oat Co.', campaign: 'Summer smoothie bowls', contact: 'Priya Shah', email: 'creators@lumenoat.example', stage: 'paid', items: [[2, 'TikTok', '30s video', 1200]], usage: ['Organic + brand reposts', 60, 300], live: -180, issued: 176, paidAfter: 19 },
  { brand: 'Saltmere Skincare', campaign: 'SPF awareness month', contact: 'Elena Brooks', email: 'pr@saltmere.example', stage: 'paid', items: [[1, 'Instagram', 'Reel', 1500], [3, 'Instagram', 'Story frame', 250]], usage: ['Paid social whitelisting', 30, 600], agency: 10, live: -160, issued: 155, paidAfter: 41 },
  { po: 'NB-4630', brand: 'Northbeam Audio', campaign: 'Earbuds holiday push', contact: 'Marcus Lee', email: 'partners@northbeam.example', stage: 'paid', items: [[1, 'YouTube', 'Integrated 90s segment', 2600]], usage: ['Paid social whitelisting', 60, 900], agency: 15, live: -130, issued: 127, terms: 45, paidAfter: 47 },
  { brand: 'Tidewell Cold Brew', campaign: 'Morning routine', contact: 'Sam Ortiz', email: 'hello@tidewell.example', stage: 'paid', currency: 'CAD', items: [[1, 'TikTok', '60s video', 1400]], live: -110, issued: 108, terms: 15, paidAfter: 9 },
  { po: 'BP-2026-118', brand: 'Brightpenny Budget', campaign: 'Back-to-school money tips', contact: 'Avery Kim', email: 'growth@brightpenny.example', stage: 'paid', items: [[1, 'YouTube', 'Dedicated video', 3800], [1, 'Newsletter', 'Sponsored section', 500]], excl: ['Personal finance apps', 60, 1000], live: -95, issued: 92, paidAfter: 35 },
  { brand: 'Fernway Outdoor', campaign: 'Fall camp cooking', contact: 'Jo Alvarez', email: 'influence@fernway.example', stage: 'paid', currency: 'CAD', items: [[2, 'Instagram', 'Reel', 1150], [1, 'YouTube', 'Short', 600]], live: -75, issued: 72, paidAfter: 28 },
  { brand: 'Pixelvale Games', campaign: 'DLC reveal', contact: 'Dana Whitfield', email: 'creators@pixelvale.example', stage: 'paid', items: [[1, 'Twitch', '3h sponsored stream', 3400]], live: -55, issued: 52, terms: 15, paidAfter: 14 },
  { brand: 'Kettlewick Kitchen', campaign: 'Cast iron care', contact: 'Noor Haddad', email: 'collabs@kettlewick.example', stage: 'paid', items: [[1, 'TikTok', '60s video', 1300], [1, 'Instagram', 'Reel crosspost', 400]], usage: ['Organic + website', 90, 500], live: -40, issued: 38, paidAfter: 22 },

  // ---- invoiced, awaiting payment ----
  { po: 'OF-88213', invoiceNote: 'Paid usage covers whitelisted ads on Meta and TikTok for 90 days from launch.', brand: 'Orbitly Fitness', campaign: 'New year, new routine', contact: 'Chris Nakamura', email: 'ap@orbitly.example', stage: 'invoiced', items: [[1, 'YouTube', 'Dedicated video', 3500], [2, 'Instagram', 'Story set', 400]], usage: ['Paid social whitelisting', 90, 1500], agency: 15, live: -62, issued: 58, terms: 30, notes: 'AP rejects invoices without the PO. Paid usage starts the day the whitelisted ads go live.' },
  { po: 'SM-PO-0192', brand: 'Saltmere Skincare', campaign: 'Winter barrier kit', contact: 'Elena Brooks', email: 'pr@saltmere.example', stage: 'invoiced', items: [[2, 'Instagram', 'Reel', 1500]], agency: 10, live: -24, issued: 20, terms: 15 },
  { brand: 'Brightpenny Budget', campaign: 'Holiday spending tracker', contact: 'Avery Kim', email: 'growth@brightpenny.example', stage: 'invoiced', items: [[1, 'TikTok', '60s video', 1600]], live: -9, issued: 6, terms: 30 },

  // ---- delivered ----
  { brand: 'Cobaltlens Cameras', campaign: 'Creator kit giveaway', contact: 'Ines Duarte', email: 'social@cobaltlens.example', stage: 'delivered', items: [[1, 'YouTube', 'Dedicated review', 4000]], excl: ['Cameras & lenses', 45, 1200], live: -3, draft: true, notes: 'Contract says invoice after 7 days live with 2 pinned comments. Draft is ready.' },
  { brand: 'Mossmaple Candles', campaign: 'Cozy season', contact: 'Hannah Price', email: 'hello@mossmaple.example', stage: 'delivered', currency: 'CAD', items: [[3, 'TikTok', '15s video', 650]], live: -1 },

  // ---- contracted ----
  { brand: 'Tidewell Cold Brew', campaign: 'Spring flavor drop', contact: 'Sam Ortiz', email: 'hello@tidewell.example', stage: 'contracted', currency: 'CAD', items: [[2, 'TikTok', '60s video', 1450]], usage: ['Paid social whitelisting', 30, 500], live: 12 },
  { brand: 'Lumen Oat Co.', campaign: 'Protein oats launch', contact: 'Priya Shah', email: 'creators@lumenoat.example', stage: 'contracted', items: [[1, 'YouTube', 'Integrated 60s segment', 2200], [1, 'TikTok', '60s video', 1800]], excl: ['Breakfast cereal', 30, 700], live: 20 },

  // ---- negotiating ----
  { brand: 'Northbeam Audio', campaign: 'Spring studio monitor', contact: 'Marcus Lee', email: 'partners@northbeam.example', stage: 'negotiating', items: [[1, 'YouTube', 'Dedicated review', 4500]], usage: ['Paid social whitelisting', 90, 1500], agency: 15, live: 35, notes: 'They asked for 6 months of paid usage. Countering at 90 days with a $1,200 renewal option.' },
  { brand: 'Kettlewick Kitchen', campaign: 'Holiday gift guide', contact: 'Noor Haddad', email: 'collabs@kettlewick.example', stage: 'negotiating', items: [[1, 'Instagram', 'Carousel', 900], [1, 'Newsletter', 'Feature', 450]], live: 28 },

  // ---- pitched ----
  { brand: 'Wrenfield Bikes', campaign: 'Commuter e-bike', contact: 'Theo Grant', email: 'marketing@wrenfield.example', stage: 'pitched', items: [[1, 'YouTube', 'Dedicated video', 3800]], live: 60, notes: 'Sent media kit and three concepts (commute vlog, garage build, rain test). Follow up Friday.' },
  { brand: 'Pixelvale Games', campaign: 'Spring update stream', contact: 'Dana Whitfield', email: 'creators@pixelvale.example', stage: 'pitched', items: [[1, 'Twitch', '2h sponsored stream', 2700]], live: 45 },
  { brand: 'Cloudnest Bedding', campaign: 'Sleep reset challenge', contact: 'Maya Lindqvist', email: 'partners@cloudnest.example', stage: 'pitched', items: [[3, 'TikTok', '30s video', 900]], live: 50 },
];

export function buildSampleData(): AppData {
  const today = todayISO();
  const year = new Date().getFullYear();
  const profile: Profile = { ...SAMPLE_PROFILE };
  const deals: Deal[] = [];
  const invoices: Invoice[] = [];
  const orderByStage = new Map<Stage, number>();

  // issue invoices in chronological order so numbering reads naturally
  const sorted = [...SPECS].sort((a, b) => (b.issued ?? -1) - (a.issued ?? -1));
  let seq = 1;

  for (const s of sorted) {
    const order = orderByStage.get(s.stage) ?? 0;
    orderByStage.set(s.stage, order + 1);
    const deliverables: Deliverable[] = s.items.map(([qty, platform, format, rate]) => ({
      id: uid(),
      qty,
      platform,
      format,
      rate,
    }));
    const deal: Deal = {
      id: uid(),
      brand: s.brand,
      campaign: s.campaign,
      contactName: s.contact,
      contactEmail: s.email,
      stage: s.stage,
      order,
      currency: s.currency ?? 'USD',
      deliverables,
      usageRights: s.usage?.[0] ?? 'Organic only',
      usageDays: s.usage?.[1] ?? 0,
      usageFee: s.usage?.[2] ?? 0,
      exclusivityCategory: s.excl?.[0] ?? '',
      exclusivityDays: s.excl?.[1] ?? 0,
      exclusivityFee: s.excl?.[2] ?? 0,
      agencyFeePct: s.agency ?? 0,
      dueDate: addDays(today, s.live),
      notes: s.notes ?? '',
      createdAt: new Date(`${addDays(today, s.live - 30)}T12:00:00`).toISOString(),
    };
    deals.push(deal);

    if (s.issued !== undefined || s.draft) {
      const issueDate = s.draft ? today : addDays(today, -(s.issued ?? 0));
      const invYear = Number(issueDate.slice(0, 4)) || year;
      const inv = invoiceFromDeal(deal, profile, formatInvoiceNumber(profile.invoicePrefix, seq++, invYear));
      inv.issueDate = issueDate;
      inv.terms = s.terms ?? 30;
      inv.createdAt = new Date(`${issueDate}T12:00:00`).toISOString();
      if (deal.currency === 'CAD') {
        inv.taxLabel = 'GST';
        inv.taxPct = 5;
      }
      if (s.po) inv.poNumber = s.po;
      if (s.invoiceNote) inv.notes = s.invoiceNote;
      if (s.draft) {
        inv.status = 'draft';
      } else if (s.paidAfter !== undefined) {
        inv.status = 'paid';
        inv.sentAt = issueDate;
        inv.paidAt = addDays(issueDate, s.paidAfter);
      } else {
        inv.status = 'sent';
        inv.sentAt = issueDate;
      }
      invoices.push(inv);
    }
  }

  profile.nextInvoiceSeq = seq;
  return { deals, invoices, profile };
}
