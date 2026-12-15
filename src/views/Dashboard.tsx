import { useMemo } from 'react';
import { useStore } from '../store';
import { convert, daysOutstanding, daysOverdue, dealGross, derivedStatus, invoiceTotals } from '../lib/calc';
import { monthKey, monthLabel, money, plural, todayISO } from '../lib/format';
import { navigate } from '../lib/router';
import { ChartCard, HBars, SERIES, StackedBars } from '../components/charts';
import { Icon, PageHeader, StatusBadge } from '../components/ui';
import { Stat } from './Invoices';

export default function Dashboard() {
  const deals = useStore((s) => s.deals);
  const invoices = useStore((s) => s.invoices);
  const profile = useStore((s) => s.profile);
  const loadSample = useStore((s) => s.loadSample);
  const newDealStage = useStore((s) => s.newDeal);
  const today = todayISO();
  const R = profile.reportingCurrency;

  const stats = useMemo(() => {
    const dealById = new Map(deals.map((d) => [d.id, d]));
    const rows = invoices
      .filter((i) => i.status !== 'draft')
      .map((inv) => {
        const total = convert(invoiceTotals(inv).total, inv.currency, R, profile.cadPerUsd);
        const fee = inv.dealId ? (dealById.get(inv.dealId)?.agencyFeePct ?? 0) : 0;
        return { inv, total, net: total * (1 - fee / 100), status: derivedStatus(inv, today) };
      });
    const paid = rows.filter((r) => r.status === 'paid');
    const open = rows.filter((r) => r.status !== 'paid');
    const overdue = rows.filter((r) => r.status === 'overdue');
    const sum = (rs: typeof rows, k: 'total' | 'net' = 'total') => rs.reduce((s, r) => s + r[k], 0);
    const avgDays = paid.length ? paid.reduce((s, r) => s + daysOutstanding(r.inv), 0) / paid.length : 0;

    // last 12 months by issue date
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

    // revenue by brand (all invoiced work), top 7 + Other
    const brandTotals = new Map<string, number>();
    for (const r of rows) {
      const name = r.inv.billToName.trim() || 'Unnamed client';
      brandTotals.set(name, (brandTotals.get(name) ?? 0) + r.total);
    }
    const ranked = [...brandTotals.entries()].sort((a, b) => b[1] - a[1]);
    const byBrand = ranked.slice(0, 7).map(([label, value]) => ({ label, value }));
    if (ranked.length > 7) byBrand.push({ label: `Other (${ranked.length - 7})`, value: ranked.slice(7).reduce((s, [, v]) => s + v, 0) });

    // average days to pay, per brand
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

    return { paid, open, overdue, sum, avgDays, byMonth, byBrand, daysByBrand, openDeals, pipeline, toInvoice };
  }, [deals, invoices, profile.cadPerUsd, R, today]);

  const fmt = (n: number) => money(n, R, { code: false });
  const fmtCompact = (n: number) => money(n, R, { compact: true, code: false });

  if (!deals.length && !invoices.length) {
    return (
      <section className="card mx-auto mt-4 max-w-2xl overflow-hidden" aria-labelledby="welcome">
        <div className="bg-gradient-to-br from-indigo-500/30 via-violet-500/10 to-transparent p-6 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-300">For creators doing brand deals</p>
          <h1 id="welcome" className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Track the deal. Send the invoice. Get paid.
          </h1>
          <p className="mt-3 max-w-prose text-indigo-100/80">
            Payout is a pipeline for your sponsorships, an invoice builder that prints clean PDFs, and a nudge when brands pay late. No
            sign-up, nothing to install: everything is saved privately in this browser.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={loadSample}>
              <Icon name="sparkle" /> Explore with sample data
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                useStore.getState().upsertDeal({ ...newDealStage('pitched'), brand: 'My first brand deal' });
                navigate('pipeline');
              }}
            >
              <Icon name="plus" /> Start from scratch
            </button>
          </div>
        </div>
        <ul className="grid gap-4 border-t border-white/10 p-6 text-sm text-indigo-100/80 sm:grid-cols-3 sm:p-8">
          <li>
            <strong className="block text-white">Pipeline</strong>
            Drag deals from pitched to paid, with deliverables, usage rights, exclusivity and agency fees.
          </li>
          <li>
            <strong className="block text-white">Invoices</strong>
            Build from a deal in one click: Net 15/30/45, tax, discounts, USD or CAD, your logo.
          </li>
          <li>
            <strong className="block text-white">Get paid</strong>
            Overdue badges, days outstanding, and a friendly reminder email copied for you.
          </li>
        </ul>
      </section>
    );
  }

  const earned = stats.sum(stats.paid);
  const outstanding = stats.sum(stats.open);
  const overdueAmt = stats.sum(stats.overdue);

  return (
    <>
      <PageHeader
        title={profile.name ? `Hi, ${profile.name.split(' ')[0]}` : 'Dashboard'}
        subtitle={`All amounts in ${R}${profile.reportingCurrency === 'USD' ? '; CAD' : '; USD'} converted at 1 USD = ${profile.cadPerUsd} CAD (change in Settings).`}
        actions={
          <a href="#/invoices" className="btn-ghost">
            <Icon name="invoice" /> Invoices
          </a>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Earned" value={fmt(earned)} sub={`${fmt(stats.sum(stats.paid, 'net'))} after agency fees`} tone="good" />
        <Stat label="Outstanding" value={fmt(outstanding)} sub={overdueAmt ? `${fmt(overdueAmt)} overdue` : plural(stats.open.length, 'invoice')} tone={overdueAmt ? 'bad' : undefined} />
        <Stat label="Avg days to pay" value={stats.paid.length ? `${Math.round(stats.avgDays)} days` : '—'} sub={`across ${plural(stats.paid.length, 'paid invoice')}`} />
        <Stat label="Open pipeline" value={fmt(stats.pipeline)} sub={`${plural(stats.openDeals.length, 'deal')} not yet invoiced`} />
      </div>

      {/* earned vs outstanding split */}
      {earned + outstanding > 0 && (
        <div className="card mt-3 p-4">
          <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs text-indigo-200/80">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: SERIES.paid }} />
              Earned {Math.round((earned / (earned + outstanding)) * 100)}%
            </span>
            <span className="flex items-center gap-1.5">
              Outstanding {Math.round((outstanding / (earned + outstanding)) * 100)}%
              <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: SERIES.outstanding }} />
            </span>
          </div>
          <div
            className="flex h-3 gap-0.5 overflow-hidden rounded-full"
            role="img"
            aria-label={`Earned ${fmt(earned)}, outstanding ${fmt(outstanding)} of ${fmt(earned + outstanding)} invoiced`}
          >
            <div style={{ width: `${(earned / (earned + outstanding)) * 100}%`, background: SERIES.paid }} />
            <div style={{ width: `${(outstanding / (earned + outstanding)) * 100}%`, background: SERIES.outstanding }} />
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <ChartCard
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
        </div>
        <div className="lg:col-span-2">
          <ChartCard
            title="Revenue by brand"
            subtitle="Everything invoiced, paid or not"
            table={{ head: ['Brand', 'Invoiced'], rows: stats.byBrand.map((d) => [d.label, fmt(d.value)]) }}
          >
            {stats.byBrand.length ? (
              <HBars data={stats.byBrand} color={SERIES.single} format={fmtCompact} ariaLabel="Revenue by brand" tooltip={(d) => <><p className="font-semibold">{d.label}</p><p className="tabular-nums">{fmt(d.value)}</p></>} />
            ) : (
              <p className="py-8 text-center text-sm text-indigo-300/60">Send an invoice to see this.</p>
            )}
          </ChartCard>
        </div>
        <div className="lg:col-span-2">
          <ChartCard
            title="Average days to pay"
            subtitle="Per brand, issue date to payment. Dashed line is your overall average."
            table={{ head: ['Brand', 'Avg days', 'Paid invoices'], rows: stats.daysByBrand.map((d) => [d.label, d.value, d.note]) }}
          >
            {stats.daysByBrand.length ? (
              <HBars
                data={stats.daysByBrand}
                color={SERIES.single}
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
              <p className="py-8 text-center text-sm text-indigo-300/60">Mark an invoice as paid to see this.</p>
            )}
          </ChartCard>
        </div>
        <section className="card p-4 sm:p-5 lg:col-span-3" aria-labelledby="attention">
          <h2 id="attention" className="font-semibold text-white">
            Needs attention
          </h2>
          <ul className="mt-3 divide-y divide-white/5 text-sm">
            {stats.overdue
              .sort((a, b) => daysOverdue(b.inv) - daysOverdue(a.inv))
              .map(({ inv }) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <StatusBadge status="overdue" detail={`${daysOverdue(inv, today)}d`} />
                  <a href={`#/invoices/${inv.id}`} className="font-medium text-white hover:underline">
                    {inv.billToName} · <span className="font-mono">{inv.number}</span>
                  </a>
                  <span className="ml-auto tabular-nums text-indigo-200">{money(invoiceTotals(inv).total, inv.currency)}</span>
                </li>
              ))}
            {stats.toInvoice.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-xs font-medium text-sky-200 ring-1 ring-inset ring-sky-300/25">Delivered</span>
                <span className="text-indigo-100">
                  {d.brand}: content is live but not invoiced yet
                </span>
                <button
                  type="button"
                  className="ml-auto text-xs font-medium text-indigo-300 hover:text-white hover:underline"
                  onClick={() => navigate(`invoices/${useStore.getState().createInvoice(d.id).id}`)}
                >
                  Create invoice
                </button>
              </li>
            ))}
            {!stats.overdue.length && !stats.toInvoice.length && <li className="py-6 text-center text-indigo-300/60">All caught up. Nothing overdue.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
