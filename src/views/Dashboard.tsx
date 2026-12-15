import { useMemo, type ReactNode } from 'react';
import type { Invoice } from '../types';
import { useStore } from '../store';
import { convert, daysOutstanding, daysOverdue, dealGross, derivedStatus, dueDate, invoiceTotals, reminderText } from '../lib/calc';
import { addDays, diffDays, monthKey, monthLabel, money, parseISODate, plural, relativeDay, todayISO } from '../lib/format';
import { copyText } from '../lib/io';
import { navigate } from '../lib/router';
import { ChartCard, HBars, SERIES, StackedBars } from '../components/charts';
import { Figure, Icon, PageHeader, StatusPill, toast } from '../components/ui';

const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Dashboard() {
  const deals = useStore((s) => s.deals);
  const invoices = useStore((s) => s.invoices);
  const profile = useStore((s) => s.profile);
  const today = todayISO();
  const R = profile.reportingCurrency;

  const stats = useMemo(() => {
    const dealById = new Map(deals.map((d) => [d.id, d]));
    const yearAgo = addDays(today, -365);
    const rows = invoices
      .filter((i) => i.status !== 'draft')
      .map((inv) => {
        const total = convert(invoiceTotals(inv).total, inv.currency, R, profile.cadPerUsd);
        const fee = inv.dealId ? (dealById.get(inv.dealId)?.agencyFeePct ?? 0) : 0;
        return { inv, total, net: total * (1 - fee / 100), status: derivedStatus(inv, today) };
      });
    const paid = rows.filter((r) => r.status === 'paid');
    const paidYear = paid.filter((r) => (r.inv.paidAt ?? '') >= yearAgo);
    const open = rows.filter((r) => r.status !== 'paid');
    const overdue = rows.filter((r) => r.status === 'overdue').sort((a, b) => daysOverdue(b.inv, today) - daysOverdue(a.inv, today));
    const sum = (rs: typeof rows, k: 'total' | 'net' = 'total') => rs.reduce((s, r) => s + r[k], 0);
    const avgDays = paid.length ? paid.reduce((s, r) => s + daysOutstanding(r.inv), 0) / paid.length : 0;

    const months: string[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const byMonth = months.map((key) => {
      const inMonth = rows.filter((r) => monthKey(r.inv.issueDate) === key);
      return {
        label: monthLabel(key),
        values: [sum(inMonth.filter((r) => r.status === 'paid')), sum(inMonth.filter((r) => r.status !== 'paid'))],
      };
    });

    const brandTotals = new Map<string, number>();
    for (const r of rows) {
      const name = r.inv.billToName.trim() || 'Unnamed client';
      brandTotals.set(name, (brandTotals.get(name) ?? 0) + r.total);
    }
    const ranked = [...brandTotals.entries()].sort((a, b) => b[1] - a[1]);
    const byBrand = ranked.slice(0, 7).map(([label, value]) => ({ label, value }));
    if (ranked.length > 7) byBrand.push({ label: `${ranked.length - 7} others`, value: ranked.slice(7).reduce((s, [, v]) => s + v, 0) });

    const dtp = new Map<string, { sum: number; n: number }>();
    for (const r of paid) {
      const name = r.inv.billToName.trim() || 'Unnamed client';
      const e = dtp.get(name) ?? { sum: 0, n: 0 };
      e.sum += daysOutstanding(r.inv);
      e.n += 1;
      dtp.set(name, e);
    }
    const daysByBrand = [...dtp.entries()]
      .map(([label, { sum: s, n }]) => ({ label, value: Math.round(s / n), note: plural(n, 'paid invoice') }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    const openDeals = deals.filter((d) => ['pitched', 'negotiating', 'contracted', 'delivered'].includes(d.stage));
    const pipeline = openDeals.reduce((s, d) => s + convert(dealGross(d), d.currency, R, profile.cadPerUsd), 0);
    const invoicedDealIds = new Set(invoices.map((i) => i.dealId));
    const toInvoice = deals.filter((d) => d.stage === 'delivered' && !invoicedDealIds.has(d.id));
    const drafts = invoices.filter((i) => i.status === 'draft');
    const dueSoon = rows
      .filter((r) => r.status === 'sent' && diffDays(today, dueDate(r.inv)) <= 7)
      .sort((a, b) => dueDate(a.inv).localeCompare(dueDate(b.inv)));

    return { paid, paidYear, open, overdue, sum, avgDays, byMonth, byBrand, daysByBrand, openDeals, pipeline, toInvoice, drafts, dueSoon };
  }, [deals, invoices, profile.cadPerUsd, R, today]);

  if (!deals.length && !invoices.length) return <Welcome />;

  const fmt = (n: number) => money(n, R, { code: false });
  const fmtCompact = (n: number) => money(n, R, { compact: true, code: false });
  const earned = stats.sum(stats.paidYear);
  const outstanding = stats.sum(stats.open);
  const overdueAmt = stats.sum(stats.overdue);
  const fastest = stats.daysByBrand[stats.daysByBrand.length - 1];
  const first = profile.name.split(' ')[0];

  const story = stats.overdue.length ? (
    <>
      <strong className="font-semibold text-ink">{fmt(overdueAmt)}</strong> is overdue across {plural(stats.overdue.length, 'invoice')}.{' '}
      {stats.overdue[0]!.inv.billToName} is the oldest, {daysOverdue(stats.overdue[0]!.inv, today)} days past due.
    </>
  ) : stats.open.length ? (
    <>
      <strong className="font-semibold text-ink">{fmt(outstanding)}</strong> is on its way across {plural(stats.open.length, 'invoice')}. Nothing is late.
    </>
  ) : (
    'Everything you’ve invoiced has been paid. Time to pitch something new.'
  );

  const remind = async (inv: Invoice) => {
    const ok = await copyText(reminderText(inv, profile, today));
    toast(ok ? `Reminder for ${inv.billToName} copied. Paste it into your email.` : 'Your browser blocked the clipboard. Open the invoice to copy it manually.', {
      tone: ok ? 'ok' : 'error',
    });
  };

  type Item = { key: string; pill: ReactNode; name: string; href?: string; meta: string; amount?: number; currency?: Invoice['currency']; action?: ReactNode };
  const attention: Item[] = [
    ...stats.overdue.map(({ inv }) => ({
      key: inv.id,
      pill: <StatusPill status="overdue" compact />,
      name: inv.billToName,
      href: `#/invoices/${inv.id}`,
      meta: `${daysOverdue(inv, today)} days late · ${inv.number}`,
      amount: invoiceTotals(inv).total,
      currency: inv.currency,
      action: (
        <button type="button" className="btn-secondary min-h-9 px-2.5 text-[13px] sm:min-h-8" onClick={() => remind(inv)} aria-label={`Copy a reminder for ${inv.billToName}`}>
          <Icon name="copy" className="size-3.5" /> Reminder
        </button>
      ),
    })),
    ...stats.dueSoon.map(({ inv }) => ({
      key: inv.id,
      pill: <StatusPill status="sent" compact />,
      name: inv.billToName,
      href: `#/invoices/${inv.id}`,
      meta: `Due ${relativeDay(dueDate(inv), today)} · ${inv.number}`,
      amount: invoiceTotals(inv).total,
      currency: inv.currency,
    })),
    ...stats.drafts.map((inv) => ({
      key: inv.id,
      pill: <StatusPill status="draft" />,
      name: inv.billToName || 'Untitled draft',
      href: `#/invoices/${inv.id}`,
      meta: 'Ready to send',
      amount: invoiceTotals(inv).total,
      currency: inv.currency,
    })),
    ...stats.toInvoice.map((d) => ({
      key: d.id,
      pill: (
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-warning-soft px-2 text-[12px] font-medium text-warning">
          <Icon name="invoice" className="size-3.5" /> Not invoiced
        </span>
      ),
      name: d.brand,
      meta: `Delivered, live ${relativeDay(d.dueDate, today)}`,
      action: (
        <button
          type="button"
          className="btn-secondary min-h-9 px-2.5 text-[13px] sm:min-h-8"
          onClick={() => navigate(`invoices/${useStore.getState().createInvoice(d.id).id}`)}
          aria-label={`Create an invoice for ${d.brand}`}
        >
          Create invoice
        </button>
      ),
    })),
  ];

  return (
    <>
      <PageHeader
        eyebrow={dayFmt.format(parseISODate(today))}
        title={`${greeting()}${first ? `, ${first}` : ''}.`}
        subtitle={story}
        actions={
          <>
            <a href="#/pipeline" className="btn-secondary">
              <Icon name="board" /> Pipeline
            </a>
            <button type="button" className="btn-primary" onClick={() => navigate(`invoices/${useStore.getState().createInvoice().id}`)}>
              <Icon name="plus" /> New invoice
            </button>
          </>
        }
      />

      {/* ledger strip */}
      <section aria-label="Key figures" className="panel overflow-hidden">
        <dl className="grid grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Earned · last 12 months',
              value: fmt(earned),
              note: `${fmt(stats.sum(stats.paidYear, 'net'))} after agency fees`,
            },
            {
              label: 'Outstanding',
              value: fmt(outstanding),
              note: overdueAmt ? (
                <span className="inline-flex items-center gap-1 font-medium text-danger">
                  <Icon name="alert" className="size-3.5" /> {fmt(overdueAmt)} overdue
                </span>
              ) : (
                `${plural(stats.open.length, 'invoice')} awaiting payment`
              ),
            },
            {
              label: 'Time to get paid',
              value: stats.paid.length ? `${Math.round(stats.avgDays)} days` : '—',
              note: fastest ? `Fastest: ${fastest.label}, ${fastest.value} days` : 'Mark invoices paid to see this',
            },
            {
              label: 'In the pipeline',
              value: fmt(stats.pipeline),
              note: `${plural(stats.openDeals.length, 'deal')} not invoiced yet`,
            },
          ].map((s, i) => (
            <div
              key={s.label}
              className={`p-4 sm:p-6 ${i % 2 ? 'border-l border-line' : ''} ${i >= 2 ? 'border-t border-line lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}
            >
              <dt className="eyebrow">{s.label}</dt>
              <dd className="mt-2">
                <Figure className="block text-[24px] leading-none sm:text-[34px]">{s.value}</Figure>
                <span className="mt-2 block text-[13px] leading-[18px] text-ink-2">{s.note}</span>
              </dd>
            </div>
          ))}
        </dl>
        {earned + outstanding > 0 && (
          <div className="border-t border-line px-4 py-4 sm:px-6">
            <div
              className="flex h-2 gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={`Of ${fmt(earned + outstanding)} invoiced: ${fmt(earned)} paid, ${fmt(outstanding)} outstanding`}
            >
              <div className="transition-[width] duration-200" style={{ width: `${(earned / (earned + outstanding)) * 100}%`, background: SERIES.paid }} />
              <div className="transition-[width] duration-200" style={{ width: `${(outstanding / (earned + outstanding)) * 100}%`, background: SERIES.outstanding }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-[12px] text-ink-2">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: SERIES.paid }} />
                Paid {Math.round((earned / (earned + outstanding)) * 100)}%
              </span>
              <span className="flex items-center gap-1.5">
                Outstanding {Math.round((outstanding / (earned + outstanding)) * 100)}%
                <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: SERIES.outstanding }} />
              </span>
            </div>
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <section className="panel p-5 sm:p-6 lg:col-span-5" aria-labelledby="attention">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="attention" className="text-[15px] font-semibold text-ink">
              Needs your attention
            </h2>
            {attention.length > 0 && <span className="num text-[13px] text-ink-3">{attention.length}</span>}
          </div>
          {attention.length ? (
            <ul className="-mx-2 divide-y divide-line">
              {attention.slice(0, 7).map((a) => (
                <li key={a.key} className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-2 py-3">
                  <div className="min-w-0">
                    {a.href ? (
                      <a href={a.href} className="block truncate text-[15px] font-medium text-ink hover:underline">
                        {a.name}
                      </a>
                    ) : (
                      <p className="truncate text-[15px] font-medium text-ink">{a.name}</p>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2">
                      {a.pill}
                      <span className="num">{a.meta}</span>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    {a.amount !== undefined && <Figure className="text-[16px]">{money(a.amount, a.currency!, { code: false })}</Figure>}
                    {a.action}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Icon name="done" className="size-6 text-success" />
              <p className="font-medium text-ink">You’re all caught up</p>
              <p className="max-w-[32ch] text-[13px] text-ink-2">Nothing overdue, no drafts waiting, and every delivered deal is invoiced.</p>
            </div>
          )}
        </section>

        <ChartCard
          className="lg:col-span-7"
          title="Invoiced by month"
          subtitle="Last 12 months, by invoice date"
          legend={[
            { label: 'Paid', color: SERIES.paid },
            { label: 'Outstanding', color: SERIES.outstanding },
          ]}
          table={{ head: ['Month', 'Paid', 'Outstanding'], rows: stats.byMonth.map((d) => [d.label, fmt(d.values[0]!), fmt(d.values[1]!)]) }}
        >
          <StackedBars
            data={stats.byMonth}
            series={[
              { label: 'Paid', color: SERIES.paid },
              { label: 'Outstanding', color: SERIES.outstanding },
            ]}
            format={fmt}
            formatAxis={fmtCompact}
            ariaLabel="Invoiced amount by month, split into paid and outstanding"
          />
        </ChartCard>

        <ChartCard
          className="lg:col-span-6"
          title="Revenue by brand"
          subtitle="Everything invoiced, paid or not"
          table={{ head: ['Brand', 'Invoiced'], rows: stats.byBrand.map((d) => [d.label, fmt(d.value)]) }}
        >
          {stats.byBrand.length ? (
            <HBars
              data={stats.byBrand}
              color={SERIES.single}
              format={fmtCompact}
              ariaLabel="Revenue by brand"
              tooltip={(d) => (
                <>
                  <p className="font-semibold">{d.label}</p>
                  <p className="num">{fmt(d.value)}</p>
                </>
              )}
            />
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-3">Send your first invoice to see who your best clients are.</p>
          )}
        </ChartCard>

        <ChartCard
          className="lg:col-span-6"
          title="Days to get paid, by brand"
          subtitle="Invoice date to payment. The dashed line is your average."
          table={{ head: ['Brand', 'Avg days', 'Paid invoices'], rows: stats.daysByBrand.map((d) => [d.label, d.value, d.note]) }}
        >
          {stats.daysByBrand.length ? (
            <HBars
              data={stats.daysByBrand}
              color={SERIES.outstanding}
              format={(n) => `${n}d`}
              reference={{ value: Math.round(stats.avgDays), label: `avg ${Math.round(stats.avgDays)}d` }}
              ariaLabel="Average days to pay by brand"
              tooltip={(d) => (
                <>
                  <p className="font-semibold">{d.label}</p>
                  <p>
                    {d.value} days on average · {d.note}
                  </p>
                </>
              )}
            />
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-3">Mark an invoice as paid and you’ll see which brands pay fastest.</p>
          )}
        </ChartCard>
      </div>
    </>
  );
}

/* ---------- first run ---------- */

function Welcome() {
  const loadSample = useStore((s) => s.loadSample);
  const newDeal = useStore((s) => s.newDeal);

  return (
    <div className="grid items-center gap-12 py-2 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16 lg:py-8">
      <section aria-labelledby="welcome">
        <p className="eyebrow mb-4">For creators who do brand deals</p>
        <h1 id="welcome" className="font-display text-[40px] leading-[1.04] font-semibold tracking-[-0.03em] text-ink sm:text-[56px]">
          Know what every deal is worth, and when it pays.
        </h1>
        <p className="mt-5 max-w-[56ch] text-[16px] leading-[26px] text-ink-2">
          Payout keeps your sponsorships in one place: the pitch, the deliverables and usage terms you agreed to, the invoice you sent, and the day the money
          landed. It runs entirely in this browser. There’s no account to make and nothing leaves your device.
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              useStore.getState().upsertDeal({ ...newDeal('pitched'), brand: 'Your first brand' });
              navigate('pipeline');
            }}
          >
            <Icon name="plus" /> Add your first deal
          </button>
          <button type="button" className="btn-secondary" onClick={loadSample}>
            <Icon name="sample" /> Explore with sample data
          </button>
        </div>

        <ol className="mt-12 space-y-6 border-t border-line pt-8">
          {[
            ['Track the deal', 'Move it from pitched to paid. Log deliverables, paid-usage windows, exclusivity and your manager’s cut.'],
            ['Invoice in one click', 'Line items come straight from the deal. Net 15, 30 or 45, tax, USD or CAD, your logo, and a PDF finance teams accept.'],
            ['Get paid on time', 'See what’s late and by how much, and copy a polite follow-up email when a brand goes quiet.'],
          ].map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[2.5rem_1fr] gap-x-2">
              <span className="font-display num pt-0.5 text-[15px] text-brand-strong">0{i + 1}</span>
              <div>
                <p className="font-semibold text-ink">{t}</p>
                <p className="mt-1 max-w-[56ch] text-[14px] leading-[22px] text-ink-2">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* composed preview of the product, not an illustration */}
      <div aria-hidden="true" className="relative mx-auto hidden w-full max-w-[460px] select-none sm:block">
        <div className="rounded-[14px] border border-line bg-surface-2 p-4">
          <p className="eyebrow mb-3 flex items-center gap-2">
            <span className="size-2 rounded-full bg-info" /> Contracted <span className="num ml-auto normal-case">$4,700</span>
          </p>
          <div className="rounded-[10px] border border-line bg-surface p-3.5 shadow-card">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-semibold">Lumen Oat Co.</p>
              <Figure className="text-[15px]">$4,700</Figure>
            </div>
            <p className="text-[13px] text-ink-2">Protein oats launch</p>
            <p className="mt-2 text-[12px] text-ink-2">1× YouTube integration · 1× TikTok 60s</p>
            <div className="mt-3 flex gap-1.5 text-[11px]">
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-ink-2">Live in 20 days</span>
              <span className="rounded-full bg-warning-soft px-2 py-0.5 text-warning">Exclusive 30d</span>
            </div>
          </div>
        </div>
        <div className="relative -mt-6 ml-10 rotate-[1.5deg] rounded-[6px] border border-[#e3dac9] bg-white p-5 text-[#17140f] shadow-lift sm:ml-16">
          <div className="flex items-start justify-between">
            <span className="font-display text-[20px] font-semibold tracking-[-0.02em]">Invoice</span>
            <span className="num text-[11px] text-[#5a5244]">RMT-2026-019</span>
          </div>
          <div className="mt-4 space-y-1.5 text-[12px]">
            <div className="flex justify-between border-b border-[#ece5d6] pb-1.5">
              <span>YouTube integration</span>
              <span className="num">$2,200.00</span>
            </div>
            <div className="flex justify-between border-b border-[#ece5d6] pb-1.5">
              <span>TikTok 60s video</span>
              <span className="num">$1,800.00</span>
            </div>
            <div className="flex justify-between border-b border-[#ece5d6] pb-1.5">
              <span>Exclusivity, 30 days</span>
              <span className="num">$700.00</span>
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-[11px] tracking-[0.04em] text-[#5a5244] uppercase">Total due · Net 30</span>
            <span className="font-display num text-[18px] font-semibold">$4,700.00</span>
          </div>
        </div>
      </div>
    </div>
  );
}
