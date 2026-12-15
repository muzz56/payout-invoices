import { useEffect, useState } from 'react';
import type { Deal, Deliverable, Platform } from '../types';
import { CURRENCIES, PLATFORMS, STAGES, STAGE_LABEL } from '../types';
import { dealGross, dealNet } from '../lib/calc';
import { money, uid } from '../lib/format';
import { selectData, useStore } from '../store';
import { Dialog, Field, Icon, NumberInput, toast } from './ui';

const USAGE_PRESETS = ['Organic only', 'Organic + brand reposts', 'Paid social whitelisting', 'Paid ads (all channels)', 'Perpetual / in-perpetuity'];

export default function DealEditor({ deal, onClose }: { deal: Deal | null; onClose: () => void }) {
  const upsertDeal = useStore((s) => s.upsertDeal);
  const deleteDeal = useStore((s) => s.deleteDeal);
  const exists = useStore((s) => (deal ? s.deals.some((d) => d.id === deal.id) : false));
  const [draft, setDraft] = useState<Deal | null>(deal);
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(deal);
    setError('');
  }, [deal]);

  if (!draft) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;

  const set = <K extends keyof Deal>(key: K, value: Deal[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const setItem = (id: string, patch: Partial<Deliverable>) =>
    set(
      'deliverables',
      draft.deliverables.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    );

  const save = () => {
    if (!draft.brand.trim()) {
      setError('Add a brand name so you can find this deal later.');
      document.getElementById('deal-brand')?.focus();
      return;
    }
    upsertDeal({
      ...draft,
      brand: draft.brand.trim(),
      deliverables: draft.deliverables.filter((d) => d.qty > 0 || d.rate > 0 || d.format.trim()),
    });
    toast(exists ? 'Deal updated' : 'Deal added');
    onClose();
  };

  const remove = () => {
    const snapshot = selectData(useStore.getState());
    deleteDeal(draft.id);
    onClose();
    toast(`Deleted ${draft.brand || 'untitled deal'}. Its invoices were kept.`, {
      action: { label: 'Undo', run: () => useStore.getState().replaceAll(snapshot) },
    });
  };

  return (
    <Dialog
      open={!!deal}
      onClose={onClose}
      title={exists ? deal?.brand || 'Untitled deal' : 'New deal'}
      description={exists ? 'Changes save when you press Save.' : 'Only the brand is required. Fill in the rest as the deal firms up.'}
      wide
      footer={
        <>
          {exists && (
            <button type="button" className="btn-danger mr-auto" onClick={remove}>
              <Icon name="trash" /> Delete
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="deal-form" className="btn-primary">
            <Icon name="check" /> Save deal
          </button>
        </>
      }
    >
      <form
        id="deal-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-6"
      >
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="sr-only">Brand and contact</legend>
          <div>
            <label htmlFor="deal-brand" className="label">
              Brand *
            </label>
            <input
              id="deal-brand"
              data-autofocus
              className="field"
              value={draft.brand}
              onChange={(e) => set('brand', e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? 'deal-brand-error' : undefined}
              autoComplete="off"
              placeholder="e.g. Lumen Oat Co."
            />
            {error && (
              <p id="deal-brand-error" className="mt-1.5 flex items-center gap-1 text-[12px] font-medium text-danger">
                {error}
              </p>
            )}
          </div>
          <Field label="Campaign">
            {(id) => <input id={id} className="field" value={draft.campaign} onChange={(e) => set('campaign', e.target.value)} placeholder="e.g. Spring launch" />}
          </Field>
          <Field label="Contact name">
            {(id) => <input id={id} className="field" value={draft.contactName} onChange={(e) => set('contactName', e.target.value)} autoComplete="off" />}
          </Field>
          <Field label="Contact email">
            {(id) => <input id={id} type="email" className="field" value={draft.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} autoComplete="off" />}
          </Field>
          <Field label="Stage">
            {(id) => (
              <select id={id} className="field" value={draft.stage} onChange={(e) => set('stage', e.target.value as Deal['stage'])}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_LABEL[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Currency">
              {(id) => (
                <select id={id} className="field" value={draft.currency} onChange={(e) => set('currency', e.target.value as Deal['currency'])}>
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Go-live date">
              {(id) => <input id={id} type="date" className="field" value={draft.dueDate} onChange={(e) => set('dueDate', e.target.value)} />}
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-[15px] font-semibold text-ink">Deliverables</legend>
          <ul className="space-y-3">
            {draft.deliverables.map((d, i) => (
              <li key={d.id} className="grid grid-cols-[4.5rem_1fr] gap-2 rounded-[10px] border border-line p-2.5 sm:grid-cols-[4.5rem_8.5rem_1fr_7.5rem_auto] sm:items-end sm:border-0 sm:p-0">
                <Field label={`Qty #${i + 1}`}>
                  {(id) => <NumberInput id={id} value={d.qty} min={0} step={1} onChange={(n) => setItem(d.id, { qty: Math.round(n) })} />}
                </Field>
                <Field label="Platform">
                  {(id) => (
                    <select id={id} className="field" value={d.platform} onChange={(e) => setItem(d.id, { platform: e.target.value as Platform })}>
                      {PLATFORMS.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Format" className="col-span-2 sm:col-span-1">
                  {(id) => <input id={id} className="field" value={d.format} onChange={(e) => setItem(d.id, { format: e.target.value })} placeholder="60s video, Story set…" />}
                </Field>
                <Field label={`Rate (${draft.currency})`}>
                  {(id) => <NumberInput id={id} value={d.rate} onChange={(n) => setItem(d.id, { rate: n })} />}
                </Field>
                <button
                  type="button"
                  className="btn-icon self-end text-ink-3 hover:bg-danger-soft hover:text-danger"
                  onClick={() => set('deliverables', draft.deliverables.filter((x) => x.id !== d.id))}
                  aria-label={`Remove deliverable ${i + 1}`}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn-secondary mt-3"
            onClick={() =>
              set('deliverables', [...draft.deliverables, { id: uid(), qty: 1, platform: 'Instagram', format: 'Reel', rate: 0 }])
            }
          >
            <Icon name="plus" /> Add deliverable
          </button>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-3 text-[15px] font-semibold text-ink">Usage rights</legend>
          <Field label="Rights granted">
            {(id) => (
              <>
                <input id={id} list="usage-presets" className="field" value={draft.usageRights} onChange={(e) => set('usageRights', e.target.value)} />
                <datalist id="usage-presets">
                  {USAGE_PRESETS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Duration (days)" hint="0 = no paid usage">
            {(id, hint) => <NumberInput id={id} aria-describedby={hint} value={draft.usageDays} step={1} onChange={(n) => set('usageDays', Math.round(n))} />}
          </Field>
          <Field label={`Usage fee (${draft.currency})`}>
            {(id) => <NumberInput id={id} value={draft.usageFee} onChange={(n) => set('usageFee', n)} />}
          </Field>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-3 text-[15px] font-semibold text-ink">Exclusivity</legend>
          <Field label="Category">
            {(id) => <input id={id} className="field" value={draft.exclusivityCategory} onChange={(e) => set('exclusivityCategory', e.target.value)} placeholder="e.g. Plant-based snacks" />}
          </Field>
          <Field label="Window (days)" hint="Counted from go-live">
            {(id, hint) => <NumberInput id={id} aria-describedby={hint} value={draft.exclusivityDays} step={1} onChange={(n) => set('exclusivityDays', Math.round(n))} />}
          </Field>
          <Field label={`Exclusivity fee (${draft.currency})`}>
            {(id) => <NumberInput id={id} value={draft.exclusivityFee} onChange={(n) => set('exclusivityFee', n)} />}
          </Field>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Agency / manager fee %" hint="Deducted from your take-home">
            {(id, hint) => <NumberInput id={id} aria-describedby={hint} value={draft.agencyFeePct} max={100} onChange={(n) => set('agencyFeePct', Math.min(100, n))} />}
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            {(id) => <textarea id={id} rows={2} className="field" value={draft.notes} onChange={(e) => set('notes', e.target.value)} />}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-[10px] border border-line bg-paper px-4 py-3" aria-live="polite">
          <p>
            <span className="eyebrow block">Deal value</span>
            <span className="font-display num mt-1 block text-[22px] font-medium tracking-[-0.02em] text-ink">{money(dealGross(draft), draft.currency)}</span>
          </p>
          <p>
            <span className="eyebrow block">You keep{draft.agencyFeePct ? ` (after ${draft.agencyFeePct}%)` : ''}</span>
            <span className="font-display num mt-1 block text-[22px] font-medium tracking-[-0.02em] text-success">{money(dealNet(draft), draft.currency)}</span>
          </p>
        </div>
      </form>
    </Dialog>
  );
}
