import { useEffect, useMemo, useState } from 'react';
import type { DerivedStatus, Invoice } from '../types';
import { selectData, useStore } from '../store';
import { convert, daysOutstanding, daysOverdue, derivedStatus, dueDate, invoiceTotals, reminderText } from '../lib/calc';
import { diffDays, formatDate, money, plural, todayISO } from '../lib/format';
import { copyText } from '../lib/io';
import { navigate } from '../lib/router';
import { Figure, Icon, PageHeader, Segmented, StatusPill, toast } from '../components/ui';

type Filter = 'all' | 'outstanding' | 'overdue' | 'paid' | 'draft';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'outstanding', label: 'Unpaid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'paid', label: 'Paid' },
  { id: 'draft', label: 'Drafts' },
];

const EMPTY_FILTER: Record<Filter, string> = {
  all: '',
  outstanding: 'Nothing unpaid. Every invoice you sent has been settled.',
  overdue: 'Nothing overdue. Every brand is paying on time.',
  paid: 'No payments recorded yet. Open a sent invoice and record the payment when it lands.',
  draft: 'No drafts. Invoices you start but haven’t sent will wait here.',
};

const matches = (f: Filter, s: DerivedStatus) => f === 'all' || (f === 'outstanding' ? s === 'sent' || s === 'overdue' : f === s);
const SORT_WEIGHT: Record<DerivedStatus, number> = { overdue: 0, sent: 1, draft: 2, paid: 3 };

/** "Due in 5 days", "12 days late", "Paid Nov 3 · 21 days" */
function whenText(inv: Invoice, status: DerivedStatus, today: string) {
  if (status === 'paid') return `Paid ${formatDate(inv.paidAt, true)} · took ${plural(daysOutstanding(inv, today), 'day')}`;
  if (status === 'overdue') return `${plural(daysOverdue(inv, today), 'day')} late`;
  const d = diffDays(today, dueDate(inv));
  if (status === 'draft') return `Not sent · Net ${inv.terms}`;
  return d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `Due in ${d} days`;
}

export default function Invoices() {
  const invoices = useStore((s) => s.invoices);
  const profile = useStore((s) => s.profile);
  const [filter, setFilter] = useState<Filter>('all');
  const today = todayISO();

  const rows = useMemo(
    () =>
      invoices
        .map((inv) => ({ inv, status: derivedStatus(inv, today), total: invoiceTotals(inv).total }))
        .sort(
          (a, b) =>
            SORT_WEIGHT[a.status] - SORT_WEIGHT[b.status] ||
            (a.status === 'paid' ? (b.inv.paidAt ?? '').localeCompare(a.inv.paidAt ?? '') : dueDate(a.inv).localeCompare(dueDate(b.inv))),
        ),
    [invoices, today],
  );

  const newInvoice = () => navigate(`invoices/${useStore.getState().createInvoice().id}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable], dialog[open]')) return;
      e.preventDefault();
      newInvoice();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const R = profile.reportingCurrency;
  const toR = (n: number, inv: Invoice) => convert(n, inv.currency, R, profile.cadPerUsd);
  const open = rows.filter((r) => r.status === 'sent' || r.status === 'overdue');
  const late = rows.filter((r) => r.status === 'overdue');
  const dueSoon = rows.filter((r) => r.status === 'sent' && diffDays(today, dueDate(r.inv)) <= 7);
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, rows.filter((r) => matches(f.id, r.status)).length])) as Record<Filter, number>;
  const visible = rows.filter((r) => matches(filter, r.status));
  const sum = (list: typeof rows) => list.reduce((s, r) => s + toR(r.total, r.inv), 0);

  const remind = async (inv: Invoice) => {
    const ok = await copyText(reminderText(inv, profile, today));
    toast(ok ? `Reminder for ${inv.number} copied. Paste it into a reply to their last email.` : 'Your browser blocked the clipboard. Try again.', {
      tone: ok ? 'ok' : 'error',
    });
  };
  const pay = (inv: Invoice) => {
    const snapshot = selectData(useStore.getState());
    useStore.getState().markPaid(inv.id);
    toast(`${inv.number} marked as paid today`, { action: { label: 'Undo', run: () => useStore.getState().replaceAll(snapshot) } });
  };

  if (!invoices.length) {
    return (
      <>
        <PageHeader eyebrow="Invoices" title="Get paid on time" />
        <div className="panel grid gap-8 p-6 sm:p-10 md:grid-cols-[1.1fr_1fr] md:items-center">
          <div>
            <h2 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.015em]">No invoices yet</h2>
            <p className="mt-2 max-w-[48ch] text-[15px] leading-6 text-ink-2">
              Start one from scratch, or open a contracted deal on the pipeline and choose Create invoice. Its deliverables, usage and fee come across
              as line items.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={newInvoice}>
                <Icon name="plus" /> New invoice
              </button>
              <a href="#/pipeline" className="btn-secondary">
                <Icon name="board" /> Go to the pipeline
              </a>
            </div>
            <p className="mt-4 text-[13px] text-ink-3">
              Tip: press <kbd className="kbd">N</kbd> on this page to start a new invoice.
            </p>
          </div>
          <ol aria-label="How invoices move" className="space-y-3 text-[14px]">
            {[
              ['Draft', 'Fill in line items, terms and the brand’s PO. The preview updates as you type.'],
              ['Sent', 'Save it as a PDF and email it. Payout starts counting days outstanding.'],
              ['Paid', 'Record the date the money landed. Your days-to-pay average updates.'],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3 rounded-[3px] border border-line bg-paper p-3">
                <span className="num font-display text-[15px] font-semibold text-brand-strong">0{i + 1}</span>
                <span>
                  <span className="font-semibold text-ink">{t}.</span> <span className="text-ink-2">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Invoices"
        title="Invoices and payments"
        subtitle={
          late.length
            ? `${plural(late.length, 'invoice')} past due. Late ones sit at the top; copy a friendly reminder and paste it into your email.`
            : 'Everything you’ve billed, sorted by what needs you first.'
        }
        actions={
          <button type="button" className="btn-primary" onClick={newInvoice} aria-keyshortcuts="N">
            <Icon name="plus" /> New invoice
          </button>
        }
      />

      <section aria-label="Totals" className="panel mb-6 overflow-hidden">
        <dl className="grid grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Unpaid', value: money(sum(open), R, { code: false }), note: `${plural(open.length, 'invoice')} sent, not yet paid` },
            {
              label: 'Overdue',
              value: money(sum(late), R, { code: false }),
              note: late.length ? (
                <span className="inline-flex items-center gap-1 font-medium text-danger">
                  <Icon name="alert" className="size-3.5" /> {plural(late.length, 'invoice')} past due
                </span>
              ) : (
                'Nothing late'
              ),
            },
            { label: 'Due in 7 days', value: money(sum(dueSoon), R, { code: false }), note: dueSoon.length ? plural(dueSoon.length, 'invoice') : 'Nothing due this week' },
            {
              label: 'Oldest unpaid',
              value: open.length ? `${Math.max(...open.map((r) => daysOutstanding(r.inv, today)))} days` : '—',
              note: 'since it was issued',
            },
          ].map((s, i) => (
            <div
              key={s.label}
              className={`@container p-4 sm:p-5 ${i % 2 ? 'border-l border-line' : ''} ${i >= 2 ? 'border-t border-line xl:border-t-0' : ''} ${i === 2 ? 'xl:border-l' : ''}`}
            >
              <dt className="eyebrow">{s.label}</dt>
              <dd className="mt-2">
                <Figure className="block text-[length:clamp(18px,17cqi,28px)] leading-none whitespace-nowrap">{s.value}</Figure>
                <span className="mt-2 block text-[13px] leading-[18px] text-ink-2">{s.note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <Segmented
          label="Show invoices"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((f) => ({ value: f.id, label: f.label, count: counts[f.id] }))}
        />
      </div>

      {!visible.length ? (
        <div className="panel flex flex-col items-center gap-2 px-6 py-12 text-center">
          <Icon name="done" className="size-6 text-success" />
          <p className="max-w-[44ch] text-[15px] text-ink-2">{EMPTY_FILTER[filter]}</p>
          <button type="button" className="btn-ghost mt-2" onClick={() => setFilter('all')}>
            Show all invoices
          </button>
        </div>
      ) : (
        <div className="panel overflow-hidden">
          {/* column heads, desktop only */}
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_9rem_8.5rem_minmax(0,auto)] gap-4 border-b border-line px-5 py-2.5 xl:grid">
            <span className="eyebrow">Client</span>
            <span className="eyebrow">Status</span>
            <span className="eyebrow">Issued</span>
            <span className="eyebrow text-right">Amount</span>
            <span className="w-[212px]" />
          </div>
          <ul aria-label={`${FILTERS.find((f) => f.id === filter)?.label} invoices`} className="divide-y divide-line">
            {visible.map(({ inv, status, total }) => (
              <li
                key={inv.id}
                className={`group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-4 transition-colors duration-150 hover:bg-paper sm:px-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_9rem_8.5rem_minmax(0,auto)] xl:py-3.5 ${
                  status === 'overdue' ? 'shadow-[inset_3px_0_0_var(--danger)]' : ''
                }`}
              >
                <div className="order-1 min-w-0 xl:order-none">
                  <a
                    href={`#/invoices/${inv.id}`}
                    className="block truncate text-[15px] font-semibold text-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                  >
                    {inv.billToName || 'No client yet'}
                  </a>
                  <p className="num mt-0.5 text-[13px] [overflow-wrap:anywhere] text-ink-3">
                    {inv.number}
                    {inv.poNumber && (
                      <>
                        {' · '}
                        <span className="inline-block max-w-full">PO {inv.poNumber}</span>
                      </>
                    )}
                  </p>
                </div>
                <div className="order-3 col-span-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 xl:order-none xl:col-span-1">
                  <StatusPill status={status} compact />
                  <span className={`text-[13px] ${status === 'overdue' ? 'font-medium text-danger' : 'text-ink-2'}`}>{whenText(inv, status, today)}</span>
                </div>
                <p className="num hidden text-[13px] text-ink-2 xl:block">{formatDate(inv.issueDate)}</p>
                <p className="order-2 text-right xl:order-none">
                  <Figure className="text-[17px]">{money(total, inv.currency, { code: false })}</Figure>
                  <span className="num ml-1 text-[11px] text-ink-3">{inv.currency}</span>
                </p>
                <div className="relative z-10 order-4 col-span-2 flex flex-wrap items-center gap-1.5 empty:hidden xl:order-none xl:empty:flex xl:col-span-1 xl:w-[212px] xl:justify-end">
                  {inv.status === 'sent' && (
                    <>
                      <button type="button" className="btn-secondary min-h-11 px-3 text-[13px] fine:min-h-9" onClick={() => remind(inv)} aria-label={`Copy a payment reminder for ${inv.number}`}>
                        <Icon name="copy" className="size-3.5" /> Reminder
                      </button>
                      <button type="button" className="btn-secondary min-h-11 px-3 text-[13px] fine:min-h-9" onClick={() => pay(inv)} aria-label={`Mark ${inv.number} as paid today`}>
                        <Icon name="check" className="size-3.5" /> Paid
                      </button>
                    </>
                  )}
                  {inv.status === 'draft' && (
                    <a href={`#/invoices/${inv.id}`} className="btn-secondary min-h-11 px-3 text-[13px] fine:min-h-9" aria-label={`Finish ${inv.number}`}>
                      <Icon name="edit" className="size-3.5" /> Finish
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-[13px] text-ink-3">
        Totals are in {R}
        {invoices.some((i) => i.currency !== R) ? ` at ${profile.cadPerUsd} CAD per USD` : ''}. Reminders are copied to your clipboard; nothing is sent from Payout.
      </p>
    </>
  );
}
