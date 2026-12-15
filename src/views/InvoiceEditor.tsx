import { useState } from 'react';
import type { Invoice, LineItem } from '../types';
import { CURRENCIES, TERMS } from '../types';
import { useStore } from '../store';
import { daysOutstanding, daysOverdue, derivedStatus, dueDate, invoiceTotals, lineTotal, reminderText } from '../lib/calc';
import { formatDate, money, todayISO, uid } from '../lib/format';
import { copyText } from '../lib/io';
import { navigate } from '../lib/router';
import { Field, Icon, NumberInput, StatusBadge, toast } from '../components/ui';
import InvoicePreview from '../components/InvoicePreview';
import LogoUpload from '../components/LogoUpload';

export default function InvoiceEditor({ id }: { id: string }) {
  const invoice = useStore((s) => s.invoices.find((i) => i.id === id));
  const invoices = useStore((s) => s.invoices);
  const deals = useStore((s) => s.deals);
  const profile = useStore((s) => s.profile);
  const upsertInvoice = useStore((s) => s.upsertInvoice);
  const { markSent, markPaid, markUnpaid, deleteInvoice } = useStore.getState();
  const [paidOn, setPaidOn] = useState(todayISO());
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');

  if (!invoice) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <h1 className="text-lg font-semibold text-white">Invoice not found</h1>
        <p className="mt-2 text-sm text-indigo-200/70">It may have been deleted, or your data was cleared.</p>
        <a href="#/invoices" className="btn-primary mt-5">
          Back to invoices
        </a>
      </div>
    );
  }

  const update = (patch: Partial<Invoice>) => upsertInvoice({ ...invoice, ...patch });
  const setItem = (itemId: string, patch: Partial<LineItem>) =>
    update({ lineItems: invoice.lineItems.map((li) => (li.id === itemId ? { ...li, ...patch } : li)) });

  const status = derivedStatus(invoice);
  const totals = invoiceTotals(invoice);
  const duplicate = invoices.some((i) => i.id !== invoice.id && i.number.trim() === invoice.number.trim());
  const linkedDeal = deals.find((d) => d.id === invoice.dealId);
  const locked = invoice.status === 'paid';

  const copyReminder = async () => {
    const ok = await copyText(reminderText(invoice, profile));
    toast(ok ? 'Reminder copied. Paste it into your email.' : 'Copy failed. Your browser blocked clipboard access.', ok ? 'ok' : 'error');
  };

  const print = () => {
    const prev = document.title;
    // the PDF file name browsers suggest comes from the document title
    document.title = `${invoice.number} ${invoice.billToName}`.trim();
    window.print();
    document.title = prev;
  };

  return (
    <>
      <div className="no-print mb-5 flex flex-wrap items-center gap-3">
        <a href="#/invoices" className="btn-icon" aria-label="Back to invoices">
          <Icon name="back" className="size-5" />
        </a>
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-white sm:text-2xl">
            <span className="font-mono">{invoice.number || 'Untitled'}</span>
            <StatusBadge status={status} detail={status === 'overdue' ? `${daysOverdue(invoice)}d late` : undefined} />
          </h1>
          <p className="mt-0.5 text-sm text-indigo-200/70">
            {money(totals.total, invoice.currency)}
            {invoice.status !== 'draft' && (
              <>
                {' · '}
                {invoice.status === 'paid'
                  ? `paid ${formatDate(invoice.paidAt)} after ${daysOutstanding(invoice)} days`
                  : `${daysOutstanding(invoice)} days outstanding · due ${formatDate(dueDate(invoice))}`}
              </>
            )}
            {invoice.status === 'draft' && ' · saved automatically'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {invoice.status === 'draft' && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                markSent(invoice.id);
                toast('Marked as sent. Days outstanding are now tracked.');
              }}
            >
              <Icon name="send" /> Mark as sent
            </button>
          )}
          {invoice.status === 'sent' && (
            <>
              <button type="button" className="btn-ghost" onClick={copyReminder}>
                <Icon name="copy" /> Copy friendly reminder
              </button>
            </>
          )}
          <button type="button" className="btn-ghost" onClick={print}>
            <Icon name="print" /> Print / Save PDF
          </button>
        </div>
      </div>

      {invoice.status === 'sent' && (
        <div className="no-print mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-emerald-400/20 bg-emerald-500/5 p-3">
          <Field label="Payment received on">
            {(fid) => <input id={fid} type="date" className="field w-44" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />}
          </Field>
          <button
            type="button"
            className="btn-primary bg-emerald-600 hover:bg-emerald-500"
            onClick={() => {
              markPaid(invoice.id, paidOn || todayISO());
              toast('Marked as paid. Nice!');
            }}
          >
            <Icon name="check" /> Mark as paid
          </button>
          <p className="text-xs text-indigo-200/60">Moves the linked deal to Paid and feeds your days-to-pay stats.</p>
        </div>
      )}
      {invoice.status === 'paid' && (
        <div className="no-print mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-indigo-100/80">
          Paid invoices are locked so your records stay accurate.
          <button type="button" className="btn-ghost ml-auto" onClick={() => markUnpaid(invoice.id)}>
            <Icon name="undo" /> Mark as unpaid
          </button>
        </div>
      )}

      {/* mobile: switch between form and preview */}
      <div className="no-print mb-4 grid grid-cols-2 rounded-xl bg-white/5 p-1 lg:hidden" role="group" aria-label="Invoice view">
        {(['edit', 'preview'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-lg py-2 text-sm font-medium capitalize ${tab === t ? 'bg-indigo-500 text-white' : 'text-indigo-200'}`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] print:block">
        <form
          className={`no-print space-y-5 ${tab === 'preview' ? 'hidden lg:block' : ''}`}
          onSubmit={(e) => e.preventDefault()}
          aria-label="Invoice details"
        >
          <fieldset disabled={locked} className="card space-y-4 p-4 disabled:opacity-70 sm:p-5">
            <legend className="sr-only">Invoice basics</legend>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Invoice number" hint={duplicate ? 'Another invoice already uses this number.' : undefined}>
                {(fid, hint) => (
                  <input
                    id={fid}
                    className={`field font-mono ${duplicate ? 'border-amber-400/60' : ''}`}
                    value={invoice.number}
                    aria-describedby={hint}
                    aria-invalid={duplicate || undefined}
                    onChange={(e) => update({ number: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Linked deal">
                {(fid) => (
                  <select id={fid} className="field" value={invoice.dealId ?? ''} onChange={(e) => update({ dealId: e.target.value || null })}>
                    <option value="">None</option>
                    {deals.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.brand}
                        {d.campaign ? ` · ${d.campaign}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Issue date">
                {(fid) => <input id={fid} type="date" className="field" value={invoice.issueDate} onChange={(e) => e.target.value && update({ issueDate: e.target.value })} />}
              </Field>
              <Field label="Currency">
                {(fid) => (
                  <select id={fid} className="field" value={invoice.currency} onChange={(e) => update({ currency: e.target.value as Invoice['currency'] })}>
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <div role="radiogroup" aria-label="Payment terms">
              <span className="label" aria-hidden="true">
                Payment terms
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-ink-950/60 p-1">
                {TERMS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={invoice.terms === t}
                    onClick={() => update({ terms: t })}
                    className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
                      invoice.terms === t ? 'bg-indigo-500 text-white' : 'text-indigo-200 hover:bg-white/5'
                    }`}
                  >
                    Net {t}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-indigo-300/60">Due {formatDate(dueDate(invoice))}</p>
            </div>
            {linkedDeal && (
              <p className="text-xs text-indigo-300/70">
                From deal: <span className="text-indigo-100">{linkedDeal.brand}</span>
                {linkedDeal.agencyFeePct > 0 && ` · ${linkedDeal.agencyFeePct}% agency fee comes out of your payout, not the invoice`}
              </p>
            )}
          </fieldset>

          <fieldset disabled={locked} className="card space-y-3 p-4 sm:p-5">
            <legend className="sr-only">Bill to</legend>
            <h2 className="text-sm font-semibold text-white">Bill to</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Client / brand">
                {(fid) => <input id={fid} className="field" value={invoice.billToName} onChange={(e) => update({ billToName: e.target.value })} />}
              </Field>
              <Field label="Billing email">
                {(fid) => <input id={fid} type="email" className="field" value={invoice.billToEmail} onChange={(e) => update({ billToEmail: e.target.value })} />}
              </Field>
            </div>
            <Field label="Address / attention line">
              {(fid) => <textarea id={fid} rows={2} className="field" value={invoice.billToAddress} onChange={(e) => update({ billToAddress: e.target.value })} />}
            </Field>
          </fieldset>

          <fieldset disabled={locked} className="card p-4 sm:p-5">
            <legend className="sr-only">Line items</legend>
            <h2 className="mb-3 text-sm font-semibold text-white">Line items</h2>
            <ul className="space-y-3">
              {invoice.lineItems.map((li, i) => (
                <li key={li.id} className="grid grid-cols-[1fr_4rem_6.5rem_auto] items-end gap-2">
                  <Field label={`Item ${i + 1}`} className="col-span-4">
                    {(fid) => (
                      <input id={fid} className="field" value={li.description} placeholder="1× TikTok 60s video" onChange={(e) => setItem(li.id, { description: e.target.value })} />
                    )}
                  </Field>
                  <p className="self-center text-xs tabular-nums text-indigo-300/70">= {money(lineTotal(li), invoice.currency, { code: false })}</p>
                  <Field label="Qty">{(fid) => <NumberInput id={fid} value={li.qty} onChange={(n) => setItem(li.id, { qty: n })} />}</Field>
                  <Field label="Rate">{(fid) => <NumberInput id={fid} value={li.unitPrice} min={-1e9} onChange={(n) => setItem(li.id, { unitPrice: n })} />}</Field>
                  <button
                    type="button"
                    className="btn-icon text-rose-300"
                    aria-label={`Remove item ${i + 1}`}
                    onClick={() => update({ lineItems: invoice.lineItems.filter((x) => x.id !== li.id) })}
                  >
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn-ghost mt-3"
              onClick={() => update({ lineItems: [...invoice.lineItems, { id: uid(), description: '', qty: 1, unitPrice: 0 }] })}
            >
              <Icon name="plus" /> Add line item
            </button>
          </fieldset>

          <fieldset disabled={locked} className="card grid grid-cols-2 gap-3 p-4 sm:p-5">
            <legend className="sr-only">Discount and tax</legend>
            <Field label="Discount type">
              {(fid) => (
                <select id={fid} className="field" value={invoice.discountType} onChange={(e) => update({ discountType: e.target.value as Invoice['discountType'] })}>
                  <option value="pct">Percent</option>
                  <option value="flat">Flat amount</option>
                </select>
              )}
            </Field>
            <Field label={invoice.discountType === 'pct' ? 'Discount %' : `Discount (${invoice.currency})`}>
              {(fid) => <NumberInput id={fid} value={invoice.discountValue} max={invoice.discountType === 'pct' ? 100 : undefined} onChange={(n) => update({ discountValue: n })} />}
            </Field>
            <Field label="Tax label" hint="e.g. GST, HST, VAT">
              {(fid, hint) => <input id={fid} aria-describedby={hint} className="field" value={invoice.taxLabel} onChange={(e) => update({ taxLabel: e.target.value })} />}
            </Field>
            <Field label="Tax %">
              {(fid) => <NumberInput id={fid} value={invoice.taxPct} max={100} onChange={(n) => update({ taxPct: n })} />}
            </Field>
            <Field label="Notes on invoice" className="col-span-2">
              {(fid) => <textarea id={fid} rows={2} className="field" value={invoice.notes} placeholder="PO number, thank-you note…" onChange={(e) => update({ notes: e.target.value })} />}
            </Field>
          </fieldset>

          <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="from-heading">
            <h2 id="from-heading" className="text-sm font-semibold text-white">
              Your details
            </h2>
            <LogoUpload compact />
            <p className="text-xs text-indigo-300/70">
              {profile.business || profile.name ? `${profile.business || profile.name}. ` : 'No business details yet. '}
              <a href="#/settings" className="text-indigo-300 underline underline-offset-2 hover:text-white">
                Edit name, address and payment details
              </a>
            </p>
          </section>

          <div className="flex justify-between">
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                if (!window.confirm(`Delete invoice ${invoice.number}? This can't be undone.`)) return;
                deleteInvoice(invoice.id);
                toast('Invoice deleted');
                navigate('invoices');
              }}
            >
              <Icon name="trash" /> Delete invoice
            </button>
          </div>
        </form>

        <div className={tab === 'edit' ? 'hidden lg:block print:block!' : ''}>
          <div className="lg:sticky lg:top-20 print:static">
            <p className="no-print mb-2 text-xs text-indigo-300/60" id="preview-note">
              Live preview: this is exactly what prints.
            </p>
            <InvoicePreview invoice={invoice} profile={profile} />
          </div>
        </div>
      </div>
    </>
  );
}
