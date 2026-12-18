import { useState, type ReactNode } from 'react';
import type { Invoice, LineItem } from '../types';
import { CURRENCIES, TERMS } from '../types';
import { selectData, useStore } from '../store';
import { daysOutstanding, daysOverdue, derivedStatus, dueDate, invoiceTotals, lineTotal, reminderText } from '../lib/calc';
import { formatDate, money, plural, relativeDay, todayISO, uid } from '../lib/format';
import { copyText } from '../lib/io';
import { navigate } from '../lib/router';
import { Field, Icon, Menu, NumberInput, Segmented, StatusPill, toast } from '../components/ui';
import InvoicePreview from '../components/InvoicePreview';
import { turnPage } from '../lib/pageTurn';
import LogoUpload from '../components/LogoUpload';

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-5 first:border-t-0 sm:px-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default function InvoiceEditor({ id }: { id: string }) {
  const invoice = useStore((s) => s.invoices.find((i) => i.id === id));
  const invoices = useStore((s) => s.invoices);
  const deals = useStore((s) => s.deals);
  const profile = useStore((s) => s.profile);
  const upsertInvoice = useStore((s) => s.upsertInvoice);
  const [paidOn, setPaidOn] = useState(todayISO());
  const [recording, setRecording] = useState(false);
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');

  if (!invoice) {
    return (
      <div className="panel mx-auto mt-10 max-w-md p-8 text-center">
        <Icon name="invoice" className="mx-auto size-6 text-ink-3" />
        <h1 className="mt-3 font-display text-[24px] font-semibold tracking-[-0.01em]">This invoice isn’t here</h1>
        <p className="mt-2 text-[14px] text-ink-2">It may have been deleted, or this browser’s data was cleared. Invoices only live on the device that made them.</p>
        <a href="#/invoices" className="btn-primary mt-6">
          Back to invoices
        </a>
      </div>
    );
  }

  const { markSent, markPaid, markUnpaid, deleteInvoice, replaceAll } = useStore.getState();
  const update = (patch: Partial<Invoice>) => upsertInvoice({ ...invoice, ...patch });
  const setItem = (itemId: string, patch: Partial<LineItem>) =>
    update({ lineItems: invoice.lineItems.map((li) => (li.id === itemId ? { ...li, ...patch } : li)) });

  const status = derivedStatus(invoice);
  const totals = invoiceTotals(invoice);
  const duplicate = invoices.some((i) => i.id !== invoice.id && i.number.trim() === invoice.number.trim());
  const linkedDeal = deals.find((d) => d.id === invoice.dealId);
  const locked = invoice.status === 'paid';
  const due = dueDate(invoice);

  const withUndo = (message: string, change: () => void) => {
    const snapshot = selectData(useStore.getState());
    change();
    toast(message, { action: { label: 'Undo', run: () => replaceAll(snapshot) } });
  };

  const copyReminder = async () => {
    const ok = await copyText(reminderText(invoice, profile));
    toast(ok ? 'Reminder copied. Paste it into a reply to their last email.' : 'Your browser blocked the clipboard. Try again from a click.', {
      tone: ok ? 'ok' : 'error',
    });
  };

  const print = () => {
    const prev = document.title;
    // browsers suggest the PDF file name from the document title
    document.title = `${invoice.number} ${invoice.billToName}`.trim();
    window.print();
    document.title = prev;
  };

  const summary =
    invoice.status === 'draft'
      ? `Draft · saved as you type`
      : invoice.status === 'paid'
        ? `Paid ${formatDate(invoice.paidAt)}, ${daysOutstanding(invoice) ? `${plural(daysOutstanding(invoice), 'day')} after issue` : 'the day it was issued'}`
        : status === 'overdue'
          ? `${daysOverdue(invoice)} days past due · issued ${formatDate(invoice.issueDate, true)}`
          : `Due ${relativeDay(due)} · issued ${formatDate(invoice.issueDate, true)}`;

  return (
    <>
      <div className="no-print mb-6">
        <a href="#/invoices" className="-ml-2 inline-flex min-h-11 items-center fine:min-h-9 gap-1.5 rounded-[2px] px-2 text-[13px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink">
          <Icon name="back" className="size-4" /> Invoices
        </a>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-display num text-[30px] leading-9 font-semibold tracking-[-0.02em] sm:text-[36px]">{invoice.number || 'Untitled'}</span>
              <StatusPill status={status} />
            </h1>
            <p className="mt-1.5 text-[14px] text-ink-2">
              <span className="font-medium text-ink">{invoice.billToName || 'No client yet'}</span> ·{' '}
              <span className="num">{money(totals.total, invoice.currency)}</span> · {summary}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {invoice.status === 'sent' && (
              <button type="button" className="btn-secondary" onClick={copyReminder}>
                <Icon name="copy" /> Copy reminder
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={print}>
              <Icon name="print" /> Print or save PDF
            </button>
            {invoice.status === 'draft' && (
              <button type="button" className="btn-primary" onClick={() => withUndo('Marked as sent. The clock on payment starts today.', () => markSent(invoice.id))}>
                <Icon name="send" /> Mark as sent
              </button>
            )}
            {invoice.status === 'sent' && (
              <button type="button" className={recording ? 'btn-secondary' : 'btn-primary'} aria-expanded={recording} onClick={() => setRecording((r) => !r)}>
                <Icon name="check" /> Record payment
              </button>
            )}
            <Menu
              label="More invoice actions"
              sections={[
                {
                  items: [
                    ...(invoice.status === 'paid'
                      ? [{ label: 'Mark as unpaid', icon: 'undo' as const, onSelect: () => withUndo('Payment removed. It’s awaiting payment again.', () => markUnpaid(invoice.id)) }]
                      : []),
                    ...(linkedDeal ? [{ label: `Open ${linkedDeal.brand} on the pipeline`, icon: 'board' as const, onSelect: () => navigate('pipeline') }] : []),
                  ],
                },
                {
                  items: [
                    {
                      label: 'Delete invoice',
                      icon: 'trash' as const,
                      danger: true,
                      onSelect: () => {
                        withUndo(`Deleted ${invoice.number}`, () => deleteInvoice(invoice.id));
                        navigate('invoices');
                      },
                    },
                  ],
                },
              ].filter((g) => g.items.length)}
            />
          </div>
        </div>

        {recording && invoice.status === 'sent' && (
          <div className="mt-4 flex animate-rise flex-wrap items-end gap-3 rounded-[3px] border border-success/30 bg-success-soft/60 p-4">
            <Field label="Payment received on">
              {(fid) => <input id={fid} type="date" className="field w-48" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />}
            </Field>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setRecording(false);
                withUndo(`${invoice.number} marked as paid`, () => markPaid(invoice.id, paidOn || todayISO()));
              }}
            >
              <Icon name="check" /> Mark as paid
            </button>
            <button type="button" className="btn-ghost" onClick={() => setRecording(false)}>
              Cancel
            </button>
            <p className="basis-full text-[13px] text-ink-2">The linked deal moves to Paid, and this payment counts toward your days-to-pay average.</p>
          </div>
        )}
        {locked && (
          <p className="mt-4 flex items-center gap-2 rounded-[3px] border border-line bg-surface px-4 py-3 text-[13px] text-ink-2">
            <Icon name="lock" className="size-4 text-ink-3" />
            Paid invoices are locked so your records match what the brand paid. Use the menu to mark it unpaid if you need to edit.
          </p>
        )}
      </div>

      {/* phones: switch between form and preview */}
      <Segmented
        label="Invoice view"
        value={tab}
        onChange={(t) => turnPage(() => setTab(t), t === 'preview' ? 'forward' : 'back')}
        className="no-print mb-4 w-full lg:hidden"
        options={[
          { value: 'edit', label: 'Edit details' },
          { value: 'preview', label: 'Preview' },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-8 print:block">
        <form className={`no-print panel h-fit overflow-hidden ${tab === 'preview' ? 'hidden lg:block' : ''}`} onSubmit={(e) => e.preventDefault()} aria-label="Invoice details">
          <fieldset disabled={locked} className="contents">
            <Section title="Basics">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Invoice number" hint={duplicate ? 'Another invoice already uses this number.' : undefined}>
                  {(fid, hint) => (
                    <input
                      id={fid}
                      className={`field num ${duplicate ? 'border-warning' : ''}`}
                      value={invoice.number}
                      aria-describedby={hint}
                      aria-invalid={duplicate || undefined}
                      onChange={(e) => update({ number: e.target.value })}
                    />
                  )}
                </Field>
                <Field label="PO / reference" hint="If the brand gave you one">
                  {(fid, hint) => <input id={fid} aria-describedby={hint} className="field num" value={invoice.poNumber} onChange={(e) => update({ poNumber: e.target.value })} />}
                </Field>
                <Field label="Issue date">
                  {(fid) => <input id={fid} type="date" className="field num" value={invoice.issueDate} onChange={(e) => e.target.value && update({ issueDate: e.target.value })} />}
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
              <div className="mt-4">
                <p className="label" id="terms-label">
                  Payment terms
                </p>
                <Segmented
                  label="Payment terms"
                  value={invoice.terms}
                  onChange={(t) => !locked && update({ terms: t })}
                  className="w-full"
                  options={TERMS.map((t) => ({ value: t, label: `Net ${t}` }))}
                />
                <p className="mt-1.5 text-[12px] text-ink-3">Due {formatDate(due)}</p>
              </div>
              <Field label="From deal" className="mt-4">
                {(fid) => (
                  <select id={fid} className="field" value={invoice.dealId ?? ''} onChange={(e) => update({ dealId: e.target.value || null })}>
                    <option value="">Not linked</option>
                    {deals.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.brand}
                        {d.campaign ? ` · ${d.campaign}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              {linkedDeal && linkedDeal.agencyFeePct > 0 && (
                <p className="mt-2 text-[12px] text-ink-3">
                  Your {linkedDeal.agencyFeePct}% agency fee is settled with your manager, so it isn’t on this invoice.
                </p>
              )}
            </Section>

            <Section title="Bill to">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Field label="Company">
                  {(fid) => <input id={fid} className="field" value={invoice.billToName} onChange={(e) => update({ billToName: e.target.value })} />}
                </Field>
                <Field label="Billing email">
                  {(fid) => <input id={fid} type="email" className="field" value={invoice.billToEmail} onChange={(e) => update({ billToEmail: e.target.value })} />}
                </Field>
              </div>
              <Field label="Address or attention line" className="mt-3">
                {(fid) => <textarea id={fid} rows={2} className="field" value={invoice.billToAddress} onChange={(e) => update({ billToAddress: e.target.value })} />}
              </Field>
            </Section>

            <Section title="Line items" aside={<span className="num text-[13px] text-ink-3">{money(totals.subtotal, invoice.currency, { code: false })}</span>}>
              <ul className="space-y-4">
                {invoice.lineItems.map((li, i) => (
                  <li key={li.id} className="grid grid-cols-[4.5rem_1fr_auto] items-end gap-2">
                    <Field label={`Item ${i + 1}`} className="col-span-3">
                      {(fid) => (
                        <input
                          id={fid}
                          className="field"
                          value={li.description}
                          placeholder="TikTok 60s video · Spring launch"
                          onChange={(e) => setItem(li.id, { description: e.target.value })}
                        />
                      )}
                    </Field>
                    <Field label="Qty">{(fid) => <NumberInput id={fid} value={li.qty} onChange={(n) => setItem(li.id, { qty: n })} />}</Field>
                    <Field label={`Rate (${invoice.currency})`}>
                      {(fid) => <NumberInput id={fid} value={li.unitPrice} min={-1e9} onChange={(n) => setItem(li.id, { unitPrice: n })} />}
                    </Field>
                    <button
                      type="button"
                      className="btn-icon text-ink-3 hover:bg-danger-soft hover:text-danger"
                      aria-label={`Remove item ${i + 1}`}
                      disabled={invoice.lineItems.length === 1}
                      onClick={() => update({ lineItems: invoice.lineItems.filter((x) => x.id !== li.id) })}
                    >
                      <Icon name="trash" />
                    </button>
                    <p className="num col-span-3 -mt-1 text-right text-[12px] text-ink-3">= {money(lineTotal(li), invoice.currency, { code: false })}</p>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="btn-secondary mt-2"
                onClick={() => update({ lineItems: [...invoice.lineItems, { id: uid(), description: '', qty: 1, unitPrice: 0 }] })}
              >
                <Icon name="plus" /> Add line item
              </button>
            </Section>

            <Section title="Discount and tax">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Discount type">
                  {(fid) => (
                    <select id={fid} className="field" value={invoice.discountType} onChange={(e) => update({ discountType: e.target.value as Invoice['discountType'] })}>
                      <option value="pct">Percent</option>
                      <option value="flat">Fixed amount</option>
                    </select>
                  )}
                </Field>
                <Field label={invoice.discountType === 'pct' ? 'Discount %' : `Discount (${invoice.currency})`}>
                  {(fid) => (
                    <NumberInput id={fid} value={invoice.discountValue} max={invoice.discountType === 'pct' ? 100 : undefined} onChange={(n) => update({ discountValue: n })} />
                  )}
                </Field>
                <Field label="Tax name" hint="GST, HST, VAT…">
                  {(fid, hint) => <input id={fid} aria-describedby={hint} className="field" value={invoice.taxLabel} onChange={(e) => update({ taxLabel: e.target.value })} />}
                </Field>
                <Field label="Tax rate %">{(fid) => <NumberInput id={fid} value={invoice.taxPct} max={100} onChange={(n) => update({ taxPct: n })} />}</Field>
              </div>
            </Section>

            <Section title="Note to the client">
              <Field label="Printed under Terms">
                {(fid) => (
                  <textarea
                    id={fid}
                    rows={2}
                    className="field"
                    value={invoice.notes}
                    placeholder="e.g. Paid usage covers whitelisted ads on Meta only."
                    onChange={(e) => update({ notes: e.target.value })}
                  />
                )}
              </Field>
            </Section>
          </fieldset>

          <Section title="From you">
            <LogoUpload compact />
            <p className="mt-3 text-[13px] text-ink-2">
              {profile.business || profile.name ? `${profile.business || profile.name}. ` : 'Your name and address aren’t set yet. '}
              <a href="#/settings" className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                Edit business details, payment info and terms
              </a>
            </p>
          </Section>
        </form>

        <div className={tab === 'edit' ? 'hidden lg:block print:block!' : ''}>
          <div className="print-desk rounded-[4px] border border-line bg-surface-2 p-3 sm:p-6 xl:p-10 print:static">
            <p className="no-print mb-3 flex items-center justify-between text-[12px] text-ink-3">
              <span>Live preview · US Letter</span>
              <span>Prints exactly like this</span>
            </p>
            <InvoicePreview invoice={invoice} profile={profile} />
          </div>
        </div>
      </div>
    </>
  );
}
