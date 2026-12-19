import type { Invoice, Profile } from '../types';
import { dueDate, invoiceTotals, lineTotal } from '../lib/calc';
import { formatDate, money, pct } from '../lib/format';
import { useChangedSinceMount } from './ui';

/*
 * The invoice document. It is always printed on white, so it uses fixed "paper" colors
 * rather than theme tokens, and is sized to a US Letter page (8.5 × 11 in).
 */
const C = {
  ink: '#17140f',
  ink2: '#5a5244',
  ink3: '#6e6555',
  line: '#e3dac9',
  brand: '#f2a900',
  success: '#276c43',
};

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-[10.5px] font-semibold tracking-[0.08em] uppercase" style={{ color: C.ink3 }}>
      {children}
    </p>
  );
}

export default function InvoicePreview({ invoice, profile }: { invoice: Invoice; profile: Profile }) {
  const t = invoiceTotals(invoice);
  const c = invoice.currency;
  const m = (n: number) => money(n, c, { code: false });
  const fromName = profile.business || profile.name;
  const items = invoice.lineItems.filter((li) => li.description.trim() || li.unitPrice);
  const due = dueDate(invoice);
  const paid = invoice.status === 'paid';
  const justPaid = useChangedSinceMount(paid) && paid;

  return (
    <div className="@container">
      <div className="sheet-stack mx-auto w-full max-w-[816px]">
      <article
        aria-label={`Invoice ${invoice.number} as it will print`}
        className="print-area sheet relative mx-auto flex w-full max-w-[816px] flex-col bg-white px-6 pt-8 pb-6 text-[12.5px] leading-[1.55] @md:aspect-[8.5/11] @md:px-10 @md:pt-12 @md:pb-10 @2xl:px-14 @2xl:pt-14"
        style={{ color: C.ink, borderTop: `4px solid ${C.brand}` }}
      >
        {/* letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 @md:max-w-[60%]">
            {profile.logoDataUrl && <img src={profile.logoDataUrl} alt="" className="mb-3 max-h-12 max-w-[160px] object-contain" />}
            <p className="font-display text-[17px] leading-6 font-semibold tracking-[-0.01em]" style={{ color: fromName ? C.ink : C.ink3 }}>
              {fromName || 'Your business name'}
            </p>
            <div style={{ color: C.ink2 }}>
              {profile.business && profile.name && <p>{profile.name}</p>}
              {profile.address && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{profile.address}</p>}
              {profile.email && <p className="[overflow-wrap:anywhere]">{profile.email}</p>}
              {profile.taxId && <p>{profile.taxId}</p>}
            </div>
          </div>
          <div className="@md:text-right">
            <h2 className="font-display text-[34px] leading-none font-semibold tracking-[-0.03em] @md:text-[40px]">Invoice</h2>
            <p className="num mt-2 text-[13px] font-medium" style={{ color: C.ink2 }}>
              {invoice.number || '—'}
            </p>
          </div>
        </header>

        {/* parties, details, amount */}
        <section className="mt-10 grid gap-6 border-y py-6 @md:grid-cols-2 @md:gap-8 @2xl:grid-cols-[1.1fr_1fr_1fr]" style={{ borderColor: C.line }}>
          <div className="min-w-0">
            <Label>Billed to</Label>
            <p className="font-semibold" style={{ color: invoice.billToName ? C.ink : C.ink3 }}>
              {invoice.billToName || 'Client name'}
            </p>
            <div style={{ color: C.ink2 }}>
              {invoice.billToAddress && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{invoice.billToAddress}</p>}
              {invoice.billToEmail && <p className="[overflow-wrap:anywhere]">{invoice.billToEmail}</p>}
            </div>
          </div>
          <div>
            <Label>Details</Label>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
              <dt style={{ color: C.ink2 }}>Issued</dt>
              <dd className="num text-right font-medium whitespace-nowrap">{formatDate(invoice.issueDate)}</dd>
              <dt style={{ color: C.ink2 }}>Due</dt>
              <dd className="num text-right font-medium whitespace-nowrap">{formatDate(due)}</dd>
              <dt style={{ color: C.ink2 }}>Terms</dt>
              <dd className="text-right font-medium whitespace-nowrap">Net {invoice.terms}</dd>
              {invoice.poNumber && (
                <>
                  <dt style={{ color: C.ink2 }}>PO / Ref.</dt>
                  <dd className="num text-right font-medium whitespace-nowrap">{invoice.poNumber}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="@md:col-span-2 @2xl:col-span-1 @2xl:text-right">
            <Label>{paid ? 'Paid in full' : 'Amount due'}</Label>
            <p className="font-display num text-[26px] leading-8 font-semibold tracking-[-0.02em]">
              {money(t.total, c, { code: false })}
              <span className="ml-1.5 text-[12px] font-medium tracking-normal" style={{ color: C.ink3 }}>
                {c}
              </span>
            </p>
            {paid && (
              <p aria-hidden="true" className="mt-2 mb-1">
                {/* the rubber stamp; the text line below says the same for screen readers */}
                <span
                  key={invoice.paidAt}
                  className={`stamp h-8 border-2 px-3 text-[15px] -rotate-6 ${justPaid ? 'animate-stamp' : ''}`}
                  style={{ color: C.success }}
                >
                  Paid
                </span>
              </p>
            )}
            {paid ? (
              <p className="mt-1 inline-flex items-center gap-1.5 font-medium" style={{ color: C.success }}>
                <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
                  <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Received {formatDate(invoice.paidAt)}
              </p>
            ) : (
              <p className="mt-1" style={{ color: C.ink2 }}>
                by {formatDate(due)}
              </p>
            )}
          </div>
        </section>

        {/* line items */}
        <table className="mt-8 w-full border-collapse text-left">
          <thead>
            <tr className="text-[10.5px] font-semibold tracking-[0.08em] uppercase" style={{ color: C.ink3 }}>
              <th scope="col" className="pb-2 font-semibold">
                Description
              </th>
              <th scope="col" className="w-10 pb-2 text-right font-semibold">
                Qty
              </th>
              <th scope="col" className="hidden w-24 pb-2 text-right font-semibold @md:table-cell print:table-cell">
                Rate
              </th>
              <th scope="col" className="w-24 pb-2 text-right font-semibold">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {items.length ? (
              items.map((li) => (
                <tr key={li.id} className="border-t align-top" style={{ borderColor: C.line }}>
                  <td className="py-3 pr-4">{li.description || <span style={{ color: C.ink3 }}>Untitled item</span>}</td>
                  <td className="num py-3 text-right">{li.qty}</td>
                  <td className="num hidden py-3 text-right @md:table-cell print:table-cell" style={{ color: C.ink2 }}>
                    {m(li.unitPrice)}
                  </td>
                  <td className="num py-3 text-right font-medium">{m(lineTotal(li))}</td>
                </tr>
              ))
            ) : (
              <tr className="border-t" style={{ borderColor: C.line }}>
                <td colSpan={4} className="py-8 text-center" style={{ color: C.ink3 }}>
                  Line items you add will appear here.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* totals */}
        <dl className="num mt-2 ml-auto grid w-full max-w-[280px] grid-cols-[1fr_auto] gap-y-1 border-t pt-3" style={{ borderColor: C.line }}>
          <dt style={{ color: C.ink2 }}>Subtotal</dt>
          <dd className="pl-6 text-right">{m(t.subtotal)}</dd>
          {t.discount > 0 && (
            <>
              <dt style={{ color: C.ink2 }}>
                Discount
                {invoice.discountType === 'pct' ? ` (${pct(invoice.discountValue)})` : ''}
              </dt>
              <dd className="pl-6 text-right">−{m(t.discount)}</dd>
            </>
          )}
          {invoice.taxPct > 0 && (
            <>
              <dt style={{ color: C.ink2 }}>
                {invoice.taxLabel || 'Tax'} ({pct(invoice.taxPct)})
              </dt>
              <dd className="pl-6 text-right">{m(t.tax)}</dd>
            </>
          )}
          <dt className="mt-2 border-t-2 pt-2.5 font-semibold" style={{ borderColor: C.ink }}>
            Total due ({c})
          </dt>
          <dd className="font-display mt-2 border-t-2 pt-2 pl-6 text-right text-[18px] font-semibold tracking-[-0.01em]" style={{ borderColor: C.ink }}>
            {m(t.total)}
          </dd>
        </dl>

        {/* payment + terms */}
        <section className="mt-10 grid gap-6 @md:mt-auto @md:grid-cols-2 @md:gap-10 @md:pt-10">
          <div>
            <Label>How to pay</Label>
            <p className="whitespace-pre-line [overflow-wrap:anywhere]" style={{ color: profile.paymentInstructions ? C.ink : C.ink3 }}>
              {profile.paymentInstructions || 'Add your payment details in Settings.'}
            </p>
            <p className="mt-1.5" style={{ color: C.ink2 }}>
              Reference{' '}
              <span className="num font-medium" style={{ color: C.ink }}>
                {invoice.number}
              </span>{' '}
              with your payment.
            </p>
          </div>
          <div>
            <Label>Terms</Label>
            <p style={{ color: C.ink2 }}>
              Due within {invoice.terms} days of the issue date ({formatDate(due)}). {profile.invoiceTerms}
            </p>
            {invoice.notes && (
              <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]" style={{ color: C.ink }}>
                {invoice.notes}
              </p>
            )}
          </div>
        </section>

        <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t pt-3 text-[10.5px]" style={{ borderColor: C.line, color: C.ink3 }}>
          <span>{[fromName, profile.email].filter(Boolean).join(' · ') || 'Payout'}</span>
          <span className="num">{invoice.number} · Page 1 of 1</span>
        </footer>
      </article>
      </div>
    </div>
  );
}
