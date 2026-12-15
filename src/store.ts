import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AppData, Deal, Invoice, Profile, Stage } from './types';
import { STAGES } from './types';
import { DEFAULT_PROFILE, buildSampleData } from './lib/sample';
import { blankInvoice, formatInvoiceNumber, invoiceFromDeal } from './lib/calc';
import { todayISO, uid } from './lib/format';
import { sanitizeDeal, sanitizeInvoice, sanitizeProfile } from './lib/io';

interface Actions {
  upsertDeal: (deal: Deal) => void;
  deleteDeal: (id: string) => void;
  /** Move a deal to a stage at a given index, re-numbering both columns. */
  moveDeal: (id: string, stage: Stage, index?: number) => void;
  newDeal: (stage?: Stage) => Deal;

  createInvoice: (dealId?: string) => Invoice;
  upsertInvoice: (inv: Invoice) => void;
  deleteInvoice: (id: string) => void;
  markSent: (id: string) => void;
  markPaid: (id: string, paidAt?: string) => void;
  markUnpaid: (id: string) => void;

  setProfile: (patch: Partial<Profile>) => void;
  loadSample: () => void;
  replaceAll: (data: AppData) => void;
  mergeIn: (data: Partial<AppData>) => { deals: number; invoices: number };
  clearAll: () => void;
}

export type Store = AppData & Actions;

function nextNumber(profile: Profile) {
  return formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceSeq);
}

function reorder(deals: Deal[], id: string, stage: Stage, index?: number): Deal[] {
  const moving = deals.find((d) => d.id === id);
  if (!moving) return deals;
  const column = deals
    .filter((d) => d.stage === stage && d.id !== id)
    .sort((a, b) => a.order - b.order);
  const at = index === undefined ? column.length : Math.max(0, Math.min(index, column.length));
  column.splice(at, 0, { ...moving, stage });
  const updated = new Map(column.map((d, i) => [d.id, { ...d, order: i }]));
  if (moving.stage !== stage) {
    deals
      .filter((d) => d.stage === moving.stage && d.id !== id)
      .sort((a, b) => a.order - b.order)
      .forEach((d, i) => updated.set(d.id, { ...d, order: i }));
  }
  return deals.map((d) => updated.get(d.id) ?? d);
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      deals: [],
      invoices: [],
      profile: DEFAULT_PROFILE,

      newDeal: (stage = 'pitched') => ({
        id: uid(),
        brand: '',
        campaign: '',
        contactName: '',
        contactEmail: '',
        stage,
        order: get().deals.filter((d) => d.stage === stage).length,
        currency: get().profile.defaultCurrency,
        deliverables: [{ id: uid(), qty: 1, platform: 'TikTok', format: '60s video', rate: 0 }],
        usageRights: 'Organic only',
        usageDays: 0,
        usageFee: 0,
        exclusivityCategory: '',
        exclusivityDays: 0,
        exclusivityFee: 0,
        agencyFeePct: 0,
        dueDate: todayISO(),
        notes: '',
        createdAt: new Date().toISOString(),
      }),

      upsertDeal: (deal) =>
        set((s) => {
          const exists = s.deals.some((d) => d.id === deal.id);
          if (!exists) return { deals: [...s.deals, deal] };
          const prev = s.deals.find((d) => d.id === deal.id)!;
          const deals = s.deals.map((d) => (d.id === deal.id ? { ...deal, stage: prev.stage } : d));
          return { deals: prev.stage === deal.stage ? deals : reorder(deals, deal.id, deal.stage) };
        }),

      deleteDeal: (id) =>
        set((s) => ({
          deals: s.deals.filter((d) => d.id !== id),
          // keep invoices (they are financial records) but detach them
          invoices: s.invoices.map((i) => (i.dealId === id ? { ...i, dealId: null } : i)),
        })),

      moveDeal: (id, stage, index) => set((s) => ({ deals: reorder(s.deals, id, stage, index) })),

      createInvoice: (dealId) => {
        const { deals, profile } = get();
        const deal = dealId ? deals.find((d) => d.id === dealId) : undefined;
        const number = nextNumber(profile);
        const inv = deal ? invoiceFromDeal(deal, profile, number) : blankInvoice(profile, number);
        set((s) => ({
          invoices: [...s.invoices, inv],
          profile: { ...s.profile, nextInvoiceSeq: s.profile.nextInvoiceSeq + 1 },
        }));
        return inv;
      },

      upsertInvoice: (inv) =>
        set((s) => ({
          invoices: s.invoices.some((i) => i.id === inv.id)
            ? s.invoices.map((i) => (i.id === inv.id ? inv : i))
            : [...s.invoices, inv],
        })),

      deleteInvoice: (id) => set((s) => ({ invoices: s.invoices.filter((i) => i.id !== id) })),

      markSent: (id) => {
        const inv = get().invoices.find((i) => i.id === id);
        if (!inv) return;
        set((s) => ({
          invoices: s.invoices.map((i) => (i.id === id ? { ...i, status: 'sent', sentAt: todayISO(), paidAt: null } : i)),
        }));
        const deal = inv.dealId ? get().deals.find((d) => d.id === inv.dealId) : undefined;
        if (deal && STAGES.indexOf(deal.stage) < STAGES.indexOf('invoiced')) get().moveDeal(deal.id, 'invoiced');
      },

      markPaid: (id, paidAt = todayISO()) => {
        const inv = get().invoices.find((i) => i.id === id);
        if (!inv) return;
        set((s) => ({
          invoices: s.invoices.map((i) =>
            i.id === id ? { ...i, status: 'paid', paidAt, sentAt: i.sentAt ?? i.issueDate } : i,
          ),
        }));
        const deal = inv.dealId ? get().deals.find((d) => d.id === inv.dealId) : undefined;
        if (deal && deal.stage !== 'paid') get().moveDeal(deal.id, 'paid');
      },

      markUnpaid: (id) =>
        set((s) => ({
          invoices: s.invoices.map((i) => (i.id === id ? { ...i, status: 'sent', paidAt: null } : i)),
        })),

      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

      loadSample: () => {
        const data = buildSampleData();
        // keep a logo the user already uploaded
        const logo = get().profile.logoDataUrl;
        set({ ...data, profile: { ...data.profile, logoDataUrl: logo ?? data.profile.logoDataUrl } });
      },

      replaceAll: (data) => set({ deals: data.deals, invoices: data.invoices, profile: data.profile }),

      mergeIn: (data) => {
        const s = get();
        const dealIds = new Set(s.deals.map((d) => d.id));
        const invIds = new Set(s.invoices.map((i) => i.id));
        const invNumbers = new Set(s.invoices.map((i) => i.number));
        const newDeals = (data.deals ?? []).filter((d) => !dealIds.has(d.id));
        const newInvoices = (data.invoices ?? []).filter((i) => !invIds.has(i.id) && !invNumbers.has(i.number));
        set({ deals: [...s.deals, ...newDeals], invoices: [...s.invoices, ...newInvoices] });
        return { deals: newDeals.length, invoices: newInvoices.length };
      },

      clearAll: () => set({ deals: [], invoices: [], profile: { ...DEFAULT_PROFILE } }),
    }),
    {
      name: 'payout-data',
      version: 2,
      // field additions are handled by the sanitizing merge below
      migrate: (persisted) => persisted as AppData,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ deals: s.deals, invoices: s.invoices, profile: s.profile }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppData>;
        return {
          ...current,
          // run saved data through the same validation as imports, so older saves gain new fields
          deals: Array.isArray(p.deals) ? p.deals.map(sanitizeDeal).filter((d): d is Deal => !!d) : current.deals,
          invoices: Array.isArray(p.invoices) ? p.invoices.map(sanitizeInvoice).filter((i): i is Invoice => !!i) : current.invoices,
          profile: p.profile ? sanitizeProfile(p.profile) : { ...DEFAULT_PROFILE },
        };
      },
    },
  ),
);

export function selectData(s: Store): AppData {
  return { deals: s.deals, invoices: s.invoices, profile: s.profile };
}
