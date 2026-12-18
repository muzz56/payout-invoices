import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  defaultDropAnimationSideEffects,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Deal, Invoice, Stage } from '../types';
import { STAGES, STAGE_LABEL } from '../types';
import { selectData, useStore } from '../store';
import { convert, daysOverdue, dealGross, dealNet, deliverableLabel, derivedStatus, exclusivityEnds } from '../lib/calc';
import { diffDays, money, plural, relativeDay, todayISO } from '../lib/format';
import { navigate } from '../lib/router';
import { useReducedMotion } from '../lib/hooks';
import { Figure, Icon, Menu, PageHeader, StatusPill, toast } from '../components/ui';
import DealEditor from '../components/DealEditor';

type Columns = Record<Stage, string[]>;

export const STAGE_DOT: Record<Stage, string> = {
  pitched: 'var(--ink-3)',
  negotiating: 'var(--warning)',
  contracted: 'var(--info)',
  delivered: 'var(--chart-paid)',
  invoiced: 'var(--brand)',
  paid: 'var(--success)',
};

const STAGE_HINT: Record<Stage, string> = {
  pitched: 'Brands you’ve reached out to.',
  negotiating: 'Rates, usage and dates on the table.',
  contracted: 'Signed. Content not live yet.',
  delivered: 'Live and ready to invoice.',
  invoiced: 'Invoice sent, waiting on payment.',
  paid: 'Money in the bank.',
};

/** Undo for any store change: snapshot first, restore on click. */
function undoable(message: string, change: () => void) {
  const snapshot = selectData(useStore.getState());
  change();
  toast(message, { action: { label: 'Undo', run: () => useStore.getState().replaceAll(snapshot) } });
}

export default function Pipeline() {
  const deals = useStore((s) => s.deals);
  const invoices = useStore((s) => s.invoices);
  const profile = useStore((s) => s.profile);
  const moveDeal = useStore((s) => s.moveDeal);
  const newDeal = useStore((s) => s.newDeal);
  const loadSample = useStore((s) => s.loadSample);
  const reduced = useReducedMotion();

  const [editing, setEditing] = useState<Deal | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragCols, setDragCols] = useState<Columns | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const landTimer = useRef<number | undefined>(undefined);

  const byId = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);
  const invoiceByDeal = useMemo(() => {
    const m = new Map<string, Invoice>();
    for (const inv of [...invoices].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) if (inv.dealId) m.set(inv.dealId, inv);
    return m;
  }, [invoices]);

  const columns = useMemo(() => {
    const cols = Object.fromEntries(STAGES.map((s) => [s, [] as string[]])) as Columns;
    [...deals].sort((a, b) => a.order - b.order).forEach((d) => cols[d.stage].push(d.id));
    return cols;
  }, [deals]);

  // "N" opens a new deal, like most trackers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.metaKey || e.ctrlKey || e.altKey || editing) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable], dialog[open]')) return;
      e.preventDefault();
      setEditing(useStore.getState().newDeal('pitched'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  const view = dragCols ?? columns;
  const stageOf = (id: UniqueIdentifier, cols: Columns): Stage | undefined =>
    (STAGES as readonly string[]).includes(String(id)) ? (id as Stage) : STAGES.find((s) => cols[s].includes(String(id)));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const name = (id: UniqueIdentifier) => byId.get(String(id))?.brand ?? 'deal';
  const where = (id: UniqueIdentifier | undefined) => {
    if (!id) return '';
    const cols = dragCols ?? columns;
    const stage = stageOf(id, cols);
    if (!stage) return '';
    const pos = cols[stage].indexOf(String(id));
    return `${STAGE_LABEL[stage]}${pos >= 0 ? `, position ${pos + 1} of ${cols[stage].length}` : ''}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}. Use arrow keys to move, space to drop, escape to cancel.`,
    onDragOver: ({ active, over }) => (over ? `${name(active.id)} is over ${where(active.id)}.` : `${name(active.id)} is not over a stage.`),
    onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped in ${where(active.id)}.` : `${name(active.id)} dropped.`),
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragCols(columns);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDragCols((prev) => {
      const cols = prev ?? columns;
      const from = stageOf(active.id, cols);
      const to = stageOf(over.id, cols);
      if (!from || !to || from === to) return prev;
      const target = cols[to].filter((x) => x !== active.id);
      const overIndex = target.indexOf(String(over.id));
      target.splice(overIndex >= 0 ? overIndex : target.length, 0, String(active.id));
      return { ...cols, [from]: cols[from].filter((x) => x !== active.id), [to]: target };
    });
  };

  const land = (id: string) => {
    setLanded(id);
    window.clearTimeout(landTimer.current);
    landTimer.current = window.setTimeout(() => setLanded(null), 800);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const cols = dragCols ?? columns;
    setActiveId(null);
    setDragCols(null);
    if (!over) return;
    const id = String(active.id);
    const stage = stageOf(id, cols);
    if (!stage) return;
    let list = cols[stage];
    const from = list.indexOf(id);
    const to = list.indexOf(String(over.id));
    if (to >= 0 && from !== to) list = arrayMove(list, from, to);
    const prev = byId.get(id);
    const index = list.indexOf(id);
    if (prev && prev.stage !== stage) {
      undoable(`${prev.brand} moved to ${STAGE_LABEL[stage]}`, () => moveDeal(id, stage, index));
    } else moveDeal(id, stage, index);
    land(id);
  };

  const moveTo = (deal: Deal, s: Stage) => {
    if (deal.stage === s) return;
    undoable(`${deal.brand} moved to ${STAGE_LABEL[s]}`, () => moveDeal(deal.id, s));
    land(deal.id);
  };

  const remove = (deal: Deal) => undoable(`Deleted ${deal.brand}`, () => useStore.getState().deleteDeal(deal.id));

  const openInvoice = (deal: Deal) => {
    const existing = invoiceByDeal.get(deal.id);
    if (existing) return navigate(`invoices/${existing.id}`);
    navigate(`invoices/${useStore.getState().createInvoice(deal.id).id}`);
  };

  const dropAnimation: DropAnimation | null = reduced
    ? null
    : {
        duration: 220,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        sideEffects: defaultDropAnimationSideEffects({
          className: { dragOverlay: 'is-dropping' },
          styles: { active: { opacity: '0' } },
        }),
      };

  const active = activeId ? byId.get(activeId) : undefined;
  const open = deals.filter((d) => d.stage !== 'paid');
  const openValue = open.reduce((s, d) => s + convert(dealGross(d), d.currency, profile.reportingCurrency, profile.cadPerUsd), 0);

  return (
    <>
      <PageHeader
        title="Pipeline"
        subtitle={
          deals.length ? (
            <>
              <strong className="font-semibold text-ink">{money(openValue, profile.reportingCurrency, { code: false })}</strong> in play across{' '}
              {plural(open.length, 'open deal')}. Drag a card to move it, or use its menu.
            </>
          ) : (
            'Every sponsorship from first pitch to paid, in one board.'
          )
        }
        actions={
          <button type="button" className="btn-primary" onClick={() => setEditing(newDeal('pitched'))}>
            <Icon name="plus" /> New deal <span className="kbd ml-1 hidden sm:inline-flex">N</span>
          </button>
        }
      />

      {!deals.length && (
        <div className="panel mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <p className="max-w-[60ch] text-[14px] text-ink-2">
            Your board is empty. Add the deal you’re working on now, or load a fictional creator’s year of deals to see how it fits together.
          </p>
          <button type="button" className="btn-secondary" onClick={loadSample}>
            <Icon name="sample" /> Load sample data
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setDragCols(null);
        }}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              'To move a deal, focus its grip and press space or enter. Use the arrow keys to move between stages and positions, space or enter to drop, and escape to cancel. Each card’s menu also has a Move to list.',
          },
        }}
      >
        <div
          className="relative -mx-4 grid snap-x snap-mandatory auto-cols-[84%] grid-flow-col gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:auto-cols-[minmax(17rem,1fr)] sm:px-6 lg:-mx-10 lg:px-10 2xl:mx-0 2xl:grid-flow-row 2xl:grid-cols-6 2xl:overflow-visible 2xl:px-0"
          role="list"
          aria-label="Pipeline stages"
        >
          {STAGES.map((stage) => (
            <Column
              key={stage}
              stage={stage}
              ids={view[stage]}
              byId={byId}
              total={view[stage].reduce((s, id) => {
                const d = byId.get(id);
                return d ? s + convert(dealGross(d), d.currency, profile.reportingCurrency, profile.cadPerUsd) : s;
              }, 0)}
              currency={profile.reportingCurrency}
              invoiceByDeal={invoiceByDeal}
              landed={landed}
              dragging={!!activeId}
              onEdit={setEditing}
              onAdd={() => setEditing(newDeal(stage))}
              onMove={moveTo}
              onInvoice={openInvoice}
              onDelete={remove}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={dropAnimation}>
          {active ? (
            <div className="cursor-grabbing">
              <CardBody deal={active} invoice={invoiceByDeal.get(active.id)} overlay />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <DealEditor deal={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function Column({
  stage,
  ids,
  byId,
  total,
  currency,
  invoiceByDeal,
  landed,
  dragging,
  onEdit,
  onAdd,
  onMove,
  onInvoice,
  onDelete,
}: {
  stage: Stage;
  ids: string[];
  byId: Map<string, Deal>;
  total: number;
  currency: Deal['currency'];
  invoiceByDeal: Map<string, Invoice>;
  landed: string | null;
  dragging: boolean;
  onEdit: (d: Deal) => void;
  onAdd: () => void;
  onMove: (d: Deal, s: Stage) => void;
  onInvoice: (d: Deal) => void;
  onDelete: (d: Deal) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const headingId = `col-${stage}`;
  // Each stage is a file folder: a tab with the stage's colour on its edge, and the cards filed inside.
  const folder = isOver ? 'border-brand-strong/50 bg-brand-soft' : 'border-line bg-surface-2';
  return (
    <div role="listitem" aria-labelledby={headingId} className="flex min-h-72 snap-start flex-col">
      <header className="flex items-end gap-2">
        <div
          className={`relative z-[1] -mb-px flex min-w-0 items-center gap-2 rounded-t-[4px] border border-b-0 px-3 pt-2 pb-1.5 ${folder}`}
          style={{ boxShadow: `inset 0 3px 0 ${STAGE_DOT[stage]}` }}
        >
          <h2 id={headingId} className="truncate text-[14px] font-semibold text-ink">
            {STAGE_LABEL[stage]}
          </h2>
          <span className="num text-[13px] text-ink-3" aria-label={`${ids.length} deals`}>
            {ids.length}
          </span>
        </div>
      </header>
      <div className={`flex flex-1 flex-col rounded-tr-[4px] rounded-b-[4px] border ${folder}`}>
        <div className="flex items-center gap-2 py-1 pr-1 pl-3">
          <Figure className="block text-[18px] leading-6 text-ink-2">{money(total, currency, { code: false, compact: total >= 100_000 })}</Figure>
          <button type="button" className="btn-icon ml-auto" onClick={onAdd} aria-label={`Add a deal to ${STAGE_LABEL[stage]}`}>
            <Icon name="plus" />
          </button>
        </div>
      <SortableContext id={stage} items={ids} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex flex-1 flex-col gap-2 px-2 pb-2" aria-label={`${STAGE_LABEL[stage]} deals`}>
          {ids.map((id) => {
            const deal = byId.get(id);
            return deal ? (
              <SortableCard
                key={id}
                deal={deal}
                invoice={invoiceByDeal.get(id)}
                landed={landed === id}
                onEdit={() => onEdit(deal)}
                onMove={(s) => onMove(deal, s)}
                onInvoice={() => onInvoice(deal)}
                onDelete={() => onDelete(deal)}
              />
            ) : null;
          })}
          {!ids.length && (
            <li
              className={`grid flex-1 place-items-center rounded-[2px] border border-dashed p-4 text-center text-[13px] leading-5 ${
                dragging ? 'border-brand-strong/60 text-ink-2' : 'border-line-strong text-ink-3'
              }`}
            >
              {dragging ? 'Drop here' : STAGE_HINT[stage]}
            </li>
          )}
        </ul>
      </SortableContext>
      </div>
    </div>
  );
}

function SortableCard({
  deal,
  invoice,
  landed,
  onEdit,
  onMove,
  onInvoice,
  onDelete,
}: {
  deal: Deal;
  invoice?: Invoice;
  landed: boolean;
  onEdit: () => void;
  onMove: (s: Stage) => void;
  onInvoice: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  // Mouse and touch can grab anywhere on the card; the keyboard uses the grip button.
  const { onKeyDown, ...pointerListeners } = listeners ?? {};
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`cursor-grab active:cursor-grabbing ${isDragging ? 'rounded-[2px] outline-2 -outline-offset-2 outline-brand-strong/50 outline-dashed [&>*]:invisible' : ''}`}
      {...pointerListeners}
    >
      <CardBody
        deal={deal}
        invoice={invoice}
        landed={landed}
        handle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            className="btn-icon -my-1 cursor-grab text-ink-3 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden"
            aria-label={`Move ${deal.brand}`}
            {...attributes}
            onKeyDown={onKeyDown as React.KeyboardEventHandler | undefined}
          >
            <Icon name="grip" />
          </button>
        }
        menu={
          <Menu
            label={`Actions for ${deal.brand}`}
            sections={[
              {
                items: [
                  { label: 'Edit deal', icon: 'edit', onSelect: onEdit },
                  {
                    label: invoice ? 'Open invoice' : 'Create invoice',
                    icon: 'invoice',
                    onSelect: onInvoice,
                  },
                ],
              },
              {
                title: 'Move to',
                items: STAGES.map((s) => ({ label: STAGE_LABEL[s], onSelect: () => onMove(s), current: s === deal.stage })),
              },
              { items: [{ label: 'Delete deal', icon: 'trash', danger: true, onSelect: onDelete }] },
            ]}
          />
        }
        onEdit={onEdit}
      />
    </li>
  );
}

function CardBody({
  deal,
  invoice,
  handle,
  menu,
  overlay,
  landed,
  onEdit,
}: {
  deal: Deal;
  invoice?: Invoice;
  handle?: React.ReactNode;
  menu?: React.ReactNode;
  overlay?: boolean;
  landed?: boolean;
  onEdit?: () => void;
}) {
  const today = todayISO();
  const gross = dealGross(deal);
  const net = dealNet(deal);
  const status = invoice ? derivedStatus(invoice, today) : null;
  const exclEnd = exclusivityEnds(deal);
  const exclLeft = exclEnd ? diffDays(today, exclEnd) : null;
  const preLive = ['pitched', 'negotiating', 'contracted'].includes(deal.stage);
  const liveIn = diffDays(today, deal.dueDate);

  return (
    <article
      className={`group index-card relative rounded-[2px] border p-3.5 text-[14px] ${
        overlay ? 'lift-shadow animate-lift border-line-strong shadow-card' : 'border-line shadow-card hover:border-line-strong'
      } ${landed ? 'land-ring' : ''}`}
    >
      <div className="index-card-head -mx-3.5 -mt-1 flex items-start gap-1 px-3.5 pb-1.5">
        <h3 className="min-w-0 flex-1 pt-1.5 leading-5 font-semibold text-ink [overflow-wrap:anywhere]">
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-[3px] text-left decoration-line-strong underline-offset-2 hover:underline pointer-coarse:after:absolute pointer-coarse:after:inset-0 pointer-coarse:after:rounded-[2px] pointer-coarse:after:content-['']"
              aria-label={`Edit ${deal.brand}`}
            >
              {deal.brand}
            </button>
          ) : (
            deal.brand
          )}
        </h3>
        {handle}
        {menu ?? (overlay ? <span className="size-8" /> : null)}
      </div>
      {deal.campaign && <p className="mt-2 line-clamp-1 text-[13px] text-ink-2">{deal.campaign}</p>}

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <Figure className="text-[18px] leading-6 text-ink">{money(gross, deal.currency, { code: false })}</Figure>
        <span className="num text-[12px] text-ink-3">
          {deal.currency === 'CAD' ? 'CAD' : ''}
          {deal.agencyFeePct > 0 && `${deal.currency === 'CAD' ? ' · ' : ''}you keep ${money(net, deal.currency, { code: false, compact: net >= 10_000 })}`}
        </span>
      </div>

      {deal.deliverables.length > 0 && (
        <p className="mt-1.5 text-[12px] leading-[18px] text-ink-2">{deal.deliverables.map(deliverableLabel).join(' · ')}</p>
      )}

      {(preLive || deal.usageDays > 0 || (exclLeft !== null && exclLeft > 0)) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] leading-5 font-medium">
          {preLive && (
            <span className="rounded-[2px] bg-surface-2 px-2 text-ink-2">
              {liveIn >= 0 ? `Live ${relativeDay(deal.dueDate, today)}` : `Was due ${relativeDay(deal.dueDate, today)}`}
            </span>
          )}
          {deal.usageDays > 0 && <span className="rounded-[2px] bg-info-soft px-2 text-info">Paid usage {deal.usageDays}d</span>}
          {exclLeft !== null && exclLeft > 0 && (
            <span className="rounded-[2px] bg-warning-soft px-2 text-warning" title={`Exclusive: ${deal.exclusivityCategory || 'category'}`}>
              Exclusive · {exclLeft}d left
            </span>
          )}
        </div>
      )}

      {invoice && status && !overlay && (
        <a
          href={`#/invoices/${invoice.id}`}
          className="relative mt-3 flex min-h-11 items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px] text-ink-2 hover:text-ink fine:min-h-0"
        >
          <span className="num">
            <span className="sr-only">Invoice </span>
            {invoice.number}
          </span>
          <StatusPill status={status} compact detail={status === 'overdue' ? `${daysOverdue(invoice, today)}d` : undefined} />
        </a>
      )}
    </article>
  );
}
