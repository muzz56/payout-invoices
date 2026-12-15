import { useMemo, useState } from 'react';
import type { DerivedStatus, Invoice } from '../types';
import { useStore } from '../store';
import { convert, daysOutstanding, daysOverdue, derivedStatus, dueDate, invoiceTotals, reminderText } from '../lib/calc';
import { formatDate, money, plural, todayISO } from '../lib/format';
import { copyText } from '../lib/io';
import { navigate } from '../lib/router';
import { Icon, PageHeader, StatusBadge, toast } from '../components/ui';

type Filter = 'all' | 'outstanding' | 'overdue' | 'paid' | 'draft';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'outstanding', label: 'Outstanding' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'paid', label: 'Paid' },
  { id: 'draft', label: 'Drafts' },
];

const matches = (f: Filter, s: DerivedStatus) =>
  f === 'all' || (f === 'outstanding' ? s === 'sent' || s === 'overdue' : f === s);

const SORT_WEIGHT: Record<DerivedStatus, number> = { overdue: 0, sent: 1, draft: 2, paid: 3 };

export default function Invoices() {
  const invoices = useStore((s) => s.invoices);
  const profile = useStore((s) => s.profile);
  const markPaid = useStore((s) => s.markPaid);
  const loadSample = useStore((s) => s.loadSample);
  const [filter, setFilter] = useState<Filter>('all');
  const today = todayISO();

  const rows = useMemo(
    () =>
      invoices
        .map((inv) => ({ inv, status: derivedStatus(inv, today), total: invoiceTotals(inv).total }))
        .sort(
          (a, b) =>
            SORT_WEIGHT[a.status] - SORT_WEIGHT[b.status] ||
            (a.status === 'paid' ? (b.inv.paidAt ?? '').localeCompare(a.inv.paidAt ?? '') : a.inv.issueDate.localeCompare(b.inv.issueDate)),
        ),
    [invoices, today],
  );

  const R = profile.reportingCurrency;
  const toR = (n: number, inv: Invoice) => convert(n, inv.currency, R, profile.cadPerUsd);
  const outstanding = rows.filter((r) => r.status === 'sent' || r.status === 'overdue');
  const overdue = rows.filter((r) => r.status === 'overdue');
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, rows.filter((r) => matches(f.id, r.status)).length])) as Record<Filter, number>;
  const visible = rows.filter((r) => matches(filter, r.status));

  const newInvoice = () => navigate(`invoices/${useStore.getState().createInvoice().id}`);
  const remind = async (inv: Invoice) => {
    const ok = await copyText(reminderText(inv, profile, today));
    toast(ok ? `Reminder for ${inv.number} copied. Paste it into your email.` : 'Copy failed. Your browser blocked clipboard access.', ok ? 'ok' : 'error');
  };
  const pay = (inv: Invoice) => {
    markPaid(inv.id);
    toast(`${inv.number} marked as paid today`);
  };

  return (
    <>
      <PageHeader
        title="Invoices & payments"
        subtitle="Overdue invoices float to the top. Copying a reminder only copies text; nothing is sent from here."
        actions={
          <button type="button" className="btn-primary" onClick={newInvoice}>
            <Icon name="plus" /> New invoice
          </button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="Outstanding" value={money(outstanding.reduce((s, r) => s + toR(r.total, r.inv), 0), R)} sub={plural(outstanding.length, 'invoice')} />
        <Stat
          label="Overdue"
          value={money(overdue.reduce((s, r) => s + toR(r.total, r.inv), 0), R)}
          sub={overdue.length ? `${plural(overdue.length, 'invoice')} past due` : 'Nothing late. Nice.'}
          tone={overdue.length ? 'bad' : undefined}
        />
        <Stat
          label="Oldest unpaid"
          value={outstanding.length ? `${Math.max(...outstanding.map((r) => daysOutstanding(r.inv, today)))} days` : '—'}
          sub="since the invoice date"
        />
      </div>

      <div role="group" aria-label="Filter invoices" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-white/5 p-1 sm:inline-flex">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === f.id ? 'bg-indigo-500 text-white' : 'text-indigo-200 hover:bg-white/5'
            }`}
          >
            {f.label}
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${filter === f.id ? 'bg-white/20' : 'bg-white/10'}`}>{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {!invoices.length ? (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <Icon name="invoice" className="size-10 text-indigo-300/60" />
          <p className="text-indigo-100/80">No invoices yet. Create one from scratch, or from a deal on the pipeline.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-primary" onClick={newInvoice}>
              <Icon name="plus" /> New invoice
            </button>
            <button type="button" className="btn-ghost" onClick={loadSample}>
              <Icon name="sparkle" /> Load sample data
            </button>
          </div>
        </div>
      ) : !visible.length ? (
        <p className="card p-8 text-center text-sm text-indigo-200/70">No {FILTERS.find((f) => f.id === filter)?.label.toLowerCase()} invoices.</p>
      ) : (
        <>
          {/* desktop table */}
          <div className="card hidden overflow-x-auto lg:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Invoices, sorted with overdue first</caption>
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-indigo-300/70">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Invoice</th>
                  <th scope="col" className="px-4 py-3 font-medium">Client</th>
                  <th scope="col" className="px-4 py-3 font-medium">Due</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Amount</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Days out</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {visible.map(({ inv, status, total }) => (
                  <tr key={inv.id} className={`transition-colors hover:bg-white/[0.03] ${status === 'overdue' ? 'bg-rose-500/[0.04]' : ''}`}>
                    <td className="px-4 py-3">
                      <a href={`#/invoices/${inv.id}`} className="whitespace-nowrap font-mono font-medium text-white hover:text-indigo-200 hover:underline">
                        {inv.number}
                      </a>
                      <div className="text-xs text-indigo-300/60">Issued {formatDate(inv.issueDate, true)}</div>
                    </td>
                    <td className="max-w-48 truncate px-4 py-3 text-indigo-100">{inv.billToName || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-indigo-100">
                      {formatDate(dueDate(inv), true)}
                      <div className="text-xs text-indigo-300/60">Net {inv.terms}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-white">{money(total, inv.currency)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={status} detail={status === 'overdue' ? `${daysOverdue(inv, today)}d late` : undefined} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-indigo-100">
                      {inv.status === 'draft' ? '—' : daysOutstanding(inv, today)}
                    </td>
                    <td className="px-4 py-3">
                      <RowActions inv={inv} onRemind={remind} onPay={pay} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* mobile cards */}
          <ul className="grid gap-3 md:grid-cols-2 lg:hidden">
            {visible.map(({ inv, status, total }) => (
              <li key={inv.id} className={`card p-4 ${status === 'overdue' ? 'border-rose-400/30' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <a href={`#/invoices/${inv.id}`} className="font-mono font-medium text-white hover:underline">
                      {inv.number}
                    </a>
                    <p className="truncate text-sm text-indigo-200/80">{inv.billToName || '—'}</p>
                  </div>
                  <p className="font-semibold tabular-nums text-white">{money(total, inv.currency)}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-indigo-300/70">
                  <StatusBadge status={status} detail={status === 'overdue' ? `${daysOverdue(inv, today)}d late` : undefined} />
                  <span>Due {formatDate(dueDate(inv), true)}</span>
                  {inv.status !== 'draft' && <span>· {daysOutstanding(inv, today)} days {inv.status === 'paid' ? 'to pay' : 'out'}</span>}
                </div>
                <div className="mt-3">
                  <RowActions inv={inv} onRemind={remind} onPay={pay} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function RowActions({ inv, onRemind, onPay }: { inv: Invoice; onRemind: (i: Invoice) => void; onPay: (i: Invoice) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-start gap-1 lg:flex-nowrap lg:justify-end">
      {inv.status === 'sent' && (
        <>
          <button type="button" className="btn-ghost min-h-8 px-2.5 py-1 text-xs" onClick={() => onRemind(inv)} aria-label={`Copy friendly reminder for ${inv.number}`}>
            <Icon name="copy" className="size-3.5" /> Reminder
          </button>
          <button type="button" className="btn-ghost min-h-8 px-2.5 py-1 text-xs" onClick={() => onPay(inv)} aria-label={`Mark ${inv.number} as paid today`}>
            <Icon name="check" className="size-3.5" /> Paid
          </button>
        </>
      )}
      <a href={`#/invoices/${inv.id}`} className="btn-ghost min-h-8 px-2.5 py-1 text-xs" aria-label={`Open ${inv.number}`}>
        Open
      </a>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className={`card p-4 ${tone === 'bad' ? 'border-rose-400/30' : ''}`}>
      <p className="text-xs font-medium uppercase tracking-wider text-indigo-300/70">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === 'bad' ? 'text-rose-200' : tone === 'good' ? 'text-emerald-200' : 'text-white'}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-indigo-300/60">{sub}</p>}
    </div>
  );
}
