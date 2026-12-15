import type { Invoice, Profile } from '../types';
import { derivedStatus, dueDate, invoiceTotals, lineTotal } from '../lib/calc';
import { formatDate, money, pct } from '../lib/format';

/** The invoice "paper". Always light, on screen and in print. */
export default function InvoicePreview({ invoice, profile }: { invoice: Invoice; profile: Profile }) {
  const t = invoiceTotals(invoice);
  const status = derivedStatus(invoice);
  const c = invoice.currency;
  const fromName = profile.business || profile.name || 'Your business name';
  const items = invoice.lineItems.filter((li) => li.description.trim() || li.unitPrice);

  return (
    <article
      aria-label={`Preview of invoice ${invoice.number}`}
      className="print-area relative overflow-hidden rounded-xl bg-white p-6 text-[13px] leading-relaxed text-slate-800 shadow-2xl shadow-black/40 sm:p-10"
    >
      {status === 'paid' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-6 top-28 -rotate-12 rounded-lg border-4 border-emerald-500/70 px-4 py-1 text-3xl font-black tracking-widest text-emerald-500/70 sm:right-12"
        >
          PAID
        </div>
      )}

      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 max-w-[60%]">
          {profile.logoDataUrl && <img src={profile.logoDataUrl} alt="" className="mb-3 max-h-14 max-w-40 object-contain" />}
          <p className={`text-base font-semibold ${profile.business || profile.name ? 'text-slate-900' : 'text-slate-400'}`}>{fromName}</p>
          {profile.business && profile.name && <p>{profile.name}</p>}
          {profile.address && <p className="whitespace-pre-line text-slate-600">{profile.address}</p>}
          {profile.email && <p className="text-slate-600">{profile.email}</p>}
        </div>
        <div className="text-right">
          <p className="text-2xl font-light tracking-[0.2em] text-indigo-600">INVOICE</p>
          <p className="mt-1 font-mono text-sm font-semibold text-slate-900">{invoice.number || '—'}</p>
        </div>
      </header>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Bill to</p>
          <p className={`mt-1 font-semibold ${invoice.billToName ? 'text-slate-900' : 'text-slate-400'}`}>{invoice.billToName || 'Client name'}</p>
          {invoice.billToAddress && <p className="whitespace-pre-line text-slate-600">{invoice.billToAddress}</p>}
          {invoice.billToEmail && <p className="text-slate-600">{invoice.billToEmail}</p>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 sm:justify-self-end">
          <dt className="text-slate-500">Issued</dt>
          <dd className="text-right font-medium text-slate-900">{formatDate(invoice.issueDate)}</dd>
          <dt className="text-slate-500">Due</dt>
          <dd className="text-right font-medium text-slate-900">{formatDate(dueDate(invoice))}</dd>
          <dt className="text-slate-500">Terms</dt>
          <dd className="text-right font-medium text-slate-900">Net {invoice.terms}</dd>
        </dl>
      </div>

      <table className="mt-8 w-full border-collapse text-left">
        <thead>
          <tr className="border-b-2 border-slate-900 text-[11px] uppercase tracking-wider text-slate-500">
            <th scope="col" className="py-2 pr-2 font-semibold">
              Description
            </th>
            <th scope="col" className="w-12 py-2 text-right font-semibold">
              Qty
            </th>
            <th scope="col" className="hidden w-28 py-2 text-right font-semibold sm:table-cell print:table-cell">
              Rate
            </th>
            <th scope="col" className="w-28 py-2 text-right font-semibold">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {items.length ? (
            items.map((li) => (
              <tr key={li.id} className="border-b border-slate-200 align-top">
                <td className="py-2.5 pr-2 text-slate-900">{li.description || <span className="text-slate-400">Untitled item</span>}</td>
                <td className="py-2.5 text-right tabular-nums">{li.qty}</td>
                <td className="hidden py-2.5 text-right tabular-nums sm:table-cell print:table-cell">{money(li.unitPrice, c, { code: false })}</td>
                <td className="py-2.5 text-right font-medium tabular-nums text-slate-900">{money(lineTotal(li), c, { code: false })}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={4} className="py-6 text-center text-slate-400">
                Add a line item to get started.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <dl className="ml-auto mt-4 grid w-full max-w-64 grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
        <dt className="text-slate-500">Subtotal</dt>
        <dd className="text-right">{money(t.subtotal, c, { code: false })}</dd>
        {t.discount > 0 && (
          <>
            <dt className="text-slate-500">Discount{invoice.discountType === 'pct' ? ` (${pct(invoice.discountValue)})` : ''}</dt>
            <dd className="text-right">−{money(t.discount, c, { code: false })}</dd>
          </>
        )}
        {invoice.taxPct > 0 && (
          <>
            <dt className="text-slate-500">
              {invoice.taxLabel || 'Tax'} ({pct(invoice.taxPct)})
            </dt>
            <dd className="text-right">{money(t.tax, c, { code: false })}</dd>
          </>
        )}
        <dt className="mt-2 border-t-2 border-slate-900 pt-2 font-semibold text-slate-900">Total due</dt>
        <dd className="mt-2 border-t-2 border-slate-900 pt-2 text-right text-base font-bold text-slate-900">{money(t.total, c)}</dd>
      </dl>

      {(profile.paymentInstructions || invoice.notes) && (
        <div className="mt-10 grid gap-6 border-t border-slate-200 pt-6 sm:grid-cols-2">
          {profile.paymentInstructions && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Payment details</p>
              <p className="mt-1 whitespace-pre-line text-slate-700">{profile.paymentInstructions}</p>
            </div>
          )}
          {invoice.notes && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Notes</p>
              <p className="mt-1 whitespace-pre-line text-slate-700">{invoice.notes}</p>
            </div>
          )}
        </div>
      )}

      <p className="mt-10 text-center text-xs text-slate-400">Thank you for the collaboration!</p>
    </article>
  );
}
