import { useRef, useState } from 'react';
import type { Profile } from '../types';
import { CURRENCIES, TERMS } from '../types';
import { selectData, useStore } from '../store';
import { formatInvoiceNumber } from '../lib/calc';
import { todayISO } from '../lib/format';
import { dealsCSV, download, exportJSON, invoicesCSV, parseImportCSV, parseJSON } from '../lib/io';
import { Field, Icon, NumberInput, PageHeader, toast } from '../components/ui';
import LogoUpload from '../components/LogoUpload';

export default function Settings() {
  const profile = useStore((s) => s.profile);
  const counts = { deals: useStore((s) => s.deals.length), invoices: useStore((s) => s.invoices.length) };
  const setProfile = useStore((s) => s.setProfile);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState('');

  const p = <K extends keyof Profile>(key: K) => ({
    value: profile[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setProfile({ [key]: e.target.value } as Partial<Profile>),
  });

  const stamp = todayISO();

  const onImport = async (file: File) => {
    const text = await file.text();
    const { replaceAll, mergeIn } = useStore.getState();
    try {
      if (file.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('{')) {
        const data = parseJSON(text);
        const replace = window.confirm(
          `Found ${data.deals.length} deals and ${data.invoices.length} invoices.\n\nOK: replace everything currently stored with this backup.\nCancel: merge them in and keep what you have.`,
        );
        if (replace) {
          replaceAll(data);
          setImportMsg(`Restored ${data.deals.length} deals and ${data.invoices.length} invoices from ${file.name}.`);
        } else {
          const added = mergeIn(data);
          setImportMsg(`Merged ${added.deals} new deals and ${added.invoices} new invoices from ${file.name}. Duplicates were skipped.`);
        }
      } else {
        const parsed = parseImportCSV(text);
        const added = mergeIn(parsed.kind === 'deals' ? { deals: parsed.deals } : { invoices: parsed.invoices });
        setImportMsg(
          parsed.kind === 'deals'
            ? `Added ${added.deals} deals from ${file.name}. Duplicates were skipped.`
            : `Added ${added.invoices} invoices from ${file.name}. Duplicates were skipped.`,
        );
      }
      toast('Import complete');
    } catch (err) {
      setImportMsg((err as Error).message);
      toast('Import failed', 'error');
    }
  };

  return (
    <>
      <PageHeader title="Settings & data" subtitle="Your details appear on every invoice. Nothing here leaves your device unless you export it." />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4 p-4 sm:p-6" aria-labelledby="profile-h">
          <h2 id="profile-h" className="font-semibold text-white">
            Your business
          </h2>
          <LogoUpload />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Your name">{(id) => <input id={id} className="field" autoComplete="name" {...p('name')} />}</Field>
            <Field label="Business / channel name">{(id) => <input id={id} className="field" autoComplete="organization" {...p('business')} />}</Field>
            <Field label="Email on invoices" className="sm:col-span-2">
              {(id) => <input id={id} type="email" className="field" autoComplete="email" {...p('email')} />}
            </Field>
            <Field label="Address" className="sm:col-span-2">
              {(id) => <textarea id={id} rows={2} className="field" autoComplete="street-address" {...p('address')} />}
            </Field>
            <Field label="Payment instructions" hint="Shown on invoices and in reminders. Avoid full account numbers if you share PDFs widely." className="sm:col-span-2">
              {(id, hint) => <textarea id={id} aria-describedby={hint} rows={3} className="field" placeholder="ACH, wire, PayPal, e-Transfer…" {...p('paymentInstructions')} />}
            </Field>
          </div>
        </section>

        <div className="space-y-6">
          <section className="card space-y-4 p-4 sm:p-6" aria-labelledby="defaults-h">
            <h2 id="defaults-h" className="font-semibold text-white">
              Invoice defaults
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Number prefix" hint={`Next: ${formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceSeq)}`}>
                {(id, hint) => <input id={id} aria-describedby={hint} className="field font-mono" maxLength={12} {...p('invoicePrefix')} />}
              </Field>
              <Field label="Next number">
                {(id) => <NumberInput id={id} value={profile.nextInvoiceSeq} min={1} step={1} onChange={(n) => setProfile({ nextInvoiceSeq: Math.max(1, Math.round(n)) })} />}
              </Field>
              <Field label="Currency">
                {(id) => (
                  <select id={id} className="field" value={profile.defaultCurrency} onChange={(e) => setProfile({ defaultCurrency: e.target.value as Profile['defaultCurrency'] })}>
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Payment terms">
                {(id) => (
                  <select id={id} className="field" value={profile.defaultTerms} onChange={(e) => setProfile({ defaultTerms: Number(e.target.value) as Profile['defaultTerms'] })}>
                    {TERMS.map((t) => (
                      <option key={t} value={t}>
                        Net {t}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Tax label">{(id) => <input id={id} className="field" {...p('defaultTaxLabel')} />}</Field>
              <Field label="Tax %">
                {(id) => <NumberInput id={id} value={profile.defaultTaxPct} max={100} onChange={(n) => setProfile({ defaultTaxPct: Math.min(100, n) })} />}
              </Field>
            </div>
          </section>

          <section className="card space-y-4 p-4 sm:p-6" aria-labelledby="report-h">
            <h2 id="report-h" className="font-semibold text-white">
              Dashboard currency
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Report in">
                {(id) => (
                  <select id={id} className="field" value={profile.reportingCurrency} onChange={(e) => setProfile({ reportingCurrency: e.target.value as Profile['reportingCurrency'] })}>
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="1 USD = ? CAD" hint="Your own rate. No live lookups.">
                {(id, hint) => <NumberInput id={id} aria-describedby={hint} value={profile.cadPerUsd} min={0.01} step={0.01} onChange={(n) => setProfile({ cadPerUsd: n > 0 ? n : 1 })} />}
              </Field>
            </div>
          </section>
        </div>

        <section className="card space-y-5 p-4 sm:p-6 lg:col-span-2" aria-labelledby="data-h">
          <div>
            <h2 id="data-h" className="font-semibold text-white">
              Your data
            </h2>
            <p className="mt-1 text-sm text-indigo-200/70">
              {counts.deals} deals and {counts.invoices} invoices are stored in this browser's local storage. Clearing your browser data deletes
              them, so export a backup now and then.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <h3 className="mb-2 text-sm font-medium text-indigo-100">Export</h3>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" onClick={() => download(`payout-backup-${stamp}.json`, exportJSON(selectData(useStore.getState())), 'application/json')}>
                  <Icon name="download" /> Full backup (JSON)
                </button>
                <button type="button" className="btn-ghost" onClick={() => download(`payout-deals-${stamp}.csv`, dealsCSV(useStore.getState().deals), 'text/csv')}>
                  <Icon name="download" /> Deals CSV
                </button>
                <button type="button" className="btn-ghost" onClick={() => download(`payout-invoices-${stamp}.csv`, invoicesCSV(useStore.getState().invoices), 'text/csv')}>
                  <Icon name="download" /> Invoices CSV
                </button>
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-medium text-indigo-100">Import</h3>
              <input
                ref={fileRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                className="sr-only"
                aria-label="Choose a JSON backup or CSV file to import"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void onImport(f);
                }}
              />
              <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" /> Import JSON or CSV
              </button>
              <p className="mt-2 text-xs text-indigo-300/60">JSON backups can replace or merge. CSVs (deals or invoices from this app) are merged.</p>
              <p className="mt-2 text-sm text-indigo-100" role="status" aria-live="polite">
                {importMsg}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-medium text-indigo-100">Start over</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    if ((counts.deals || counts.invoices) && !window.confirm('Replace your current data with fictional sample data?')) return;
                    useStore.getState().loadSample();
                    toast('Sample data loaded');
                  }}
                >
                  <Icon name="sparkle" /> Load sample data
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    if (!window.confirm('Delete all deals, invoices and settings from this browser? Export a backup first if you might need them.')) return;
                    useStore.getState().clearAll();
                    toast('All data cleared');
                  }}
                >
                  <Icon name="trash" /> Clear everything
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
