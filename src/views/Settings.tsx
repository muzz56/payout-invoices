import { useRef, useState, type ReactNode } from 'react';
import type { AppData, Profile } from '../types';
import { CURRENCIES, TERMS } from '../types';
import { selectData, useStore } from '../store';
import { formatInvoiceNumber } from '../lib/calc';
import { plural, todayISO } from '../lib/format';
import { dealsCSV, download, exportJSON, invoicesCSV, parseImportCSV, parseJSON } from '../lib/io';
import { Dialog, Field, Icon, NumberInput, PageHeader, Segmented, ThemeSwitch, toast } from '../components/ui';
import LogoUpload from '../components/LogoUpload';

/** Settings row: what it is on the left, the controls on the right. */
function Row({ id, title, description, children }: { id: string; title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 border-t border-line py-7 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 id={id} className="text-[16px] font-semibold text-ink">
          {title}
        </h2>
        <p className="mt-1 max-w-[40ch] text-[14px] leading-[21px] text-ink-2">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

type ImportResult = { tone: 'ok' | 'error'; text: string } | null;

export default function Settings() {
  const profile = useStore((s) => s.profile);
  const dealCount = useStore((s) => s.deals.length);
  const invoiceCount = useStore((s) => s.invoices.length);
  const setProfile = useStore((s) => s.setProfile);
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult>(null);
  const [pending, setPending] = useState<{ name: string; data: AppData } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const p = <K extends keyof Profile>(key: K) => ({
    value: profile[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setProfile({ [key]: e.target.value } as Partial<Profile>),
  });

  const stamp = todayISO();
  const hasData = dealCount + invoiceCount > 0;

  const undoable = (message: string, change: () => void) => {
    const snapshot = selectData(useStore.getState());
    change();
    toast(message, { action: { label: 'Undo', run: () => useStore.getState().replaceAll(snapshot) } });
  };

  const onFile = async (file: File) => {
    setResult(null);
    const text = await file.text();
    try {
      if (file.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('{')) {
        const data = parseJSON(text);
        if (!hasData) {
          undoable(`Restored ${plural(data.deals.length, 'deal')} and ${plural(data.invoices.length, 'invoice')}`, () => useStore.getState().replaceAll(data));
          setResult({ tone: 'ok', text: `Restored ${plural(data.deals.length, 'deal')} and ${plural(data.invoices.length, 'invoice')} from ${file.name}.` });
        } else setPending({ name: file.name, data });
      } else {
        const parsed = parseImportCSV(text);
        let added = { deals: 0, invoices: 0 };
        undoable(`Imported ${file.name}`, () => {
          added = useStore.getState().mergeIn(parsed.kind === 'deals' ? { deals: parsed.deals } : { invoices: parsed.invoices });
        });
        setResult({
          tone: 'ok',
          text:
            parsed.kind === 'deals'
              ? `Added ${plural(added.deals, 'deal')} from ${file.name}. Rows you already had were skipped.`
              : `Added ${plural(added.invoices, 'invoice')} from ${file.name}. Rows you already had were skipped.`,
        });
      }
    } catch (err) {
      setResult({ tone: 'error', text: (err as Error).message });
    }
  };

  const applyImport = (mode: 'replace' | 'merge') => {
    if (!pending) return;
    const { name, data } = pending;
    setPending(null);
    if (mode === 'replace') {
      undoable('Backup restored', () => useStore.getState().replaceAll(data));
      setResult({ tone: 'ok', text: `Replaced your data with ${plural(data.deals.length, 'deal')} and ${plural(data.invoices.length, 'invoice')} from ${name}.` });
    } else {
      let added = { deals: 0, invoices: 0 };
      undoable('Backup merged', () => {
        added = useStore.getState().mergeIn(data);
      });
      setResult({ tone: 'ok', text: `Merged ${plural(added.deals, 'new deal')} and ${plural(added.invoices, 'new invoice')} from ${name}. Duplicates were skipped.` });
    }
  };

  return (
    <>
      <PageHeader eyebrow="Settings" title="Your business" subtitle="These details print on every invoice. Nothing here leaves this device unless you export it." />

      <div className="panel px-5 py-7 sm:px-8">
        <Row id="s-identity" title="Letterhead" description="Who the invoice is from. Brands’ finance teams match payments to this name and email.">
          <LogoUpload />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Field label="Your name">{(id) => <input id={id} className="field" autoComplete="name" {...p('name')} />}</Field>
            <Field label="Business or channel name">{(id) => <input id={id} className="field" autoComplete="organization" {...p('business')} />}</Field>
            <Field label="Billing email">{(id) => <input id={id} type="email" className="field" autoComplete="email" {...p('email')} />}</Field>
            <Field label="Tax ID" hint="EIN, GST/HST number… optional">
              {(id, hint) => <input id={id} aria-describedby={hint} className="field num" {...p('taxId')} />}
            </Field>
            <Field label="Mailing address" className="sm:col-span-2">
              {(id) => <textarea id={id} rows={2} className="field" autoComplete="street-address" {...p('address')} />}
            </Field>
          </div>
        </Row>

        <Row id="s-pay" title="Getting paid" description="Printed in the “How to pay” block and pasted into reminders.">
          <Field label="Payment instructions" hint="Bank name, last four digits, PayPal or Interac e-Transfer email. Skip full account numbers if PDFs get forwarded around.">
            {(id, hint) => (
              <textarea
                id={id}
                aria-describedby={hint}
                rows={4}
                className="field"
                placeholder={'ACH or wire to Northpoint Bank, account ending 4417\nRouting number on request'}
                {...p('paymentInstructions')}
              />
            )}
          </Field>
          <Field label="Standard terms" hint="Printed under Terms on every invoice, after the due date." className="mt-4">
            {(id, hint) => <textarea id={id} aria-describedby={hint} rows={3} className="field" {...p('invoiceTerms')} />}
          </Field>
        </Row>

        <Row id="s-defaults" title="New invoices" description="What a fresh invoice starts with. You can change any of it per invoice.">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Number prefix" hint={`Next one: ${formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceSeq)}`}>
              {(id, hint) => <input id={id} aria-describedby={hint} className="field num" maxLength={12} {...p('invoicePrefix')} />}
            </Field>
            <Field label="Next number">
              {(id) => <NumberInput id={id} value={profile.nextInvoiceSeq} min={1} step={1} onChange={(n) => setProfile({ nextInvoiceSeq: Math.max(1, Math.round(n)) })} />}
            </Field>
            <Field label="Tax name">{(id) => <input id={id} className="field" {...p('defaultTaxLabel')} />}</Field>
            <Field label="Tax rate %">
              {(id) => <NumberInput id={id} value={profile.defaultTaxPct} max={100} onChange={(n) => setProfile({ defaultTaxPct: Math.min(100, n) })} />}
            </Field>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="label">Currency</p>
              <Segmented
                label="Default currency"
                value={profile.defaultCurrency}
                onChange={(c) => setProfile({ defaultCurrency: c })}
                className="w-full"
                options={CURRENCIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
            <div>
              <p className="label">Payment terms</p>
              <Segmented
                label="Default payment terms"
                value={profile.defaultTerms}
                onChange={(t) => setProfile({ defaultTerms: t })}
                className="w-full"
                options={TERMS.map((t) => ({ value: t, label: `Net ${t}` }))}
              />
            </div>
          </div>
        </Row>

        <Row id="s-report" title="Reporting" description="The Overview adds USD and CAD together using your own rate. Payout never looks rates up online.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="label">Show totals in</p>
              <Segmented
                label="Reporting currency"
                value={profile.reportingCurrency}
                onChange={(c) => setProfile({ reportingCurrency: c })}
                className="w-full"
                options={CURRENCIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
            <Field label="CAD per 1 USD">
              {(id) => <NumberInput id={id} value={profile.cadPerUsd} min={0.01} step={0.01} onChange={(n) => setProfile({ cadPerUsd: n > 0 ? n : 1 })} />}
            </Field>
          </div>
        </Row>

        <Row id="s-look" title="Appearance" description="Light, dark, or follow your system setting. Printed invoices are always on white paper.">
          <div className="max-w-[240px]">
            <ThemeSwitch />
          </div>
        </Row>

        <Row
          id="s-data"
          title="Backup and import"
          description={`${plural(dealCount, 'deal')} and ${plural(invoiceCount, 'invoice')} live in this browser only. Clearing site data deletes them, so export a backup now and then.`}
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={!hasData}
              onClick={() => download(`payout-backup-${stamp}.json`, exportJSON(selectData(useStore.getState())), 'application/json')}
            >
              <Icon name="download" /> Full backup (JSON)
            </button>
            <button type="button" className="btn-secondary" disabled={!dealCount} onClick={() => download(`payout-deals-${stamp}.csv`, dealsCSV(useStore.getState().deals), 'text/csv')}>
              <Icon name="download" /> Deals CSV
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={!invoiceCount}
              onClick={() => download(`payout-invoices-${stamp}.csv`, invoicesCSV(useStore.getState().invoices), 'text/csv')}
            >
              <Icon name="download" /> Invoices CSV
            </button>
          </div>

          <div className="mt-5 rounded-[10px] border border-dashed border-line-strong p-4">
            <input
              ref={fileRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void onFile(f);
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px] text-ink-2">
                Restore a Payout backup, or add deals or invoices from a CSV exported here.
              </p>
              <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" /> Choose a file
              </button>
            </div>
            <div role="status" aria-live="polite">
              {result && (
                <p
                  className={`mt-3 flex items-start gap-2 rounded-[8px] px-3 py-2 text-[13px] ${
                    result.tone === 'ok' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
                  }`}
                >
                  <Icon name={result.tone === 'ok' ? 'done' : 'alert'} className="mt-0.5 size-4 shrink-0" />
                  <span>{result.tone === 'error' ? `Couldn’t import that file. ${result.text}` : result.text}</span>
                </p>
              )}
            </div>
          </div>
        </Row>

        <Row id="s-reset" title="Start over" description="Try Payout with a fictional creator’s year of deals, or wipe this browser clean.">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => undoable('Sample data loaded. Your previous data is one Undo away.', () => useStore.getState().loadSample())}
            >
              <Icon name="sample" /> Load sample data
            </button>
            <button type="button" className="btn-danger" disabled={!hasData} onClick={() => setConfirmClear(true)}>
              <Icon name="trash" /> Delete all data
            </button>
          </div>
        </Row>
      </div>

      <Dialog
        open={!!pending}
        onClose={() => setPending(null)}
        title="Restore this backup?"
        description={pending ? `${pending.name} has ${plural(pending.data.deals.length, 'deal')} and ${plural(pending.data.invoices.length, 'invoice')}.` : undefined}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button type="button" className="btn-secondary" onClick={() => applyImport('merge')}>
              Merge with mine
            </button>
            <button type="button" className="btn-primary" data-autofocus onClick={() => applyImport('replace')}>
              Replace everything
            </button>
          </>
        }
      >
        <p className="text-[14px] leading-[21px] text-ink-2">
          <span className="font-medium text-ink">Replace</span> swaps your current {plural(dealCount, 'deal')}, {plural(invoiceCount, 'invoice')} and settings
          for the backup. <span className="font-medium text-ink">Merge</span> adds anything you don’t already have and keeps your settings. Either way you can
          undo right after.
        </p>
      </Dialog>

      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Delete everything?"
        description="Deals, invoices, your logo and settings are removed from this browser."
        footer={
          <>
            <button type="button" className="btn-ghost" data-autofocus onClick={() => setConfirmClear(false)}>
              Keep my data
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                setConfirmClear(false);
                undoable('All data deleted', () => useStore.getState().clearAll());
              }}
            >
              <Icon name="trash" /> Delete all data
            </button>
          </>
        }
      >
        <p className="text-[14px] leading-[21px] text-ink-2">
          You’ll have a few seconds to undo. After that it’s gone, unless you{' '}
          <button
            type="button"
            className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
            onClick={() => download(`payout-backup-${stamp}.json`, exportJSON(selectData(useStore.getState())), 'application/json')}
          >
            download a backup first
          </button>
          .
        </p>
      </Dialog>
    </>
  );
}
