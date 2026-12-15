import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Deal, Invoice, Stage } from '../types';
import { STAGES, STAGE_LABEL } from '../types';
import { useStore } from '../store';
import { convert, daysOverdue, dealGross, dealNet, deliverableLabel, derivedStatus, exclusivityEnds } from '../lib/calc';
import { diffDays, formatDate, money, todayISO } from '../lib/format';
import { navigate } from '../lib/router';
import { useReducedMotion } from '../lib/hooks';
import { Icon, PageHeader, StatusBadge, toast } from '../components/ui';
import DealEditor from '../components/DealEditor';

type Columns = Record<Stage, string[]>;

const STAGE_ACCENT: Record<Stage, string> = {
  pitched: 'bg-slate-400',
  negotiating: 'bg-amber-400',
  contracted: 'bg-violet-400',
  delivered: 'bg-sky-400',
  invoiced: 'bg-indigo-400',
  paid: 'bg-emerald-400',
};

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

  const view = dragCols ?? columns;
  const stageOf = (id: UniqueIdentifier, cols: Columns): Stage | undefined =>
    (STAGES as readonly string[]).includes(String(id)) ? (id as Stage) : STAGES.find((s) => cols[s].includes(String(id)));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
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
    onDragOver: ({ active, over }) => (over ? `${name(active.id)} is over ${where(active.id)}.` : `${name(active.id)} is not over a column.`),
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

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const cols = dragCols ?? columns;
    setActiveId(null);
    setDragCols(null);
    if (!over) return;
    const stage = stageOf(active.id, cols);
    if (!stage) return;
    let list = cols[stage];
    const from = list.indexOf(String(active.id));
    const to = list.indexOf(String(over.id));
    if (to >= 0 && from !== to) list = arrayMove(list, from, to);
    const prev = byId.get(String(active.id));
    moveDeal(String(active.id), stage, list.indexOf(String(active.id)));
    if (prev && prev.stage !== stage) toast(`${prev.brand} moved to ${STAGE_LABEL[stage]}`);
  };

  const createInvoice = (deal: Deal) => {
    const existing = invoiceByDeal.get(deal.id);
    if (existing) return navigate(`invoices/${existing.id}`);
    const inv = useStore.getState().createInvoice(deal.id);
    navigate(`invoices/${inv.id}`);
  };

  const active = activeId ? byId.get(activeId) : undefined;
  const openValue = deals
    .filter((d) => d.stage !== 'paid')
    .reduce((s, d) => s + convert(dealGross(d), d.currency, profile.reportingCurrency, profile.cadPerUsd), 0);

  return (
    <>
      <PageHeader
        title="Deal pipeline"
        subtitle={
          deals.length ? (
            <>
              {deals.length} deals · {money(openValue, profile.reportingCurrency)} in play. Drag cards between stages, or use a card's
              grip with the keyboard (space to pick up, arrows to move).
            </>
          ) : (
            'Track every brand deal from first pitch to paid.'
          )
        }
        actions={
          <button type="button" className="btn-primary" onClick={() => setEditing(newDeal('pitched'))}>
            <Icon name="plus" /> New deal
          </button>
        }
      />

      {!deals.length && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <p className="text-sm text-indigo-100/80">No deals yet. Add your first one, or explore with fictional sample data.</p>
          <button type="button" className="btn-ghost" onClick={loadSample}>
            <Icon name="sparkle" /> Load sample data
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
              'To move a deal, press space or enter on its grip. Use the arrow keys to move between stages and positions, space or enter to drop, and escape to cancel.',
          },
        }}
      >
        <div
          className="relative -mx-4 grid snap-x snap-mandatory auto-cols-[82%] grid-flow-col gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:auto-cols-[minmax(15rem,1fr)] sm:px-6 xl:mx-0 xl:grid-flow-row xl:grid-cols-6 xl:overflow-visible xl:px-0"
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
              onEdit={setEditing}
              onAdd={() => setEditing(newDeal(stage))}
              onMove={(deal, s) => {
                moveDeal(deal.id, s);
                toast(`${deal.brand} moved to ${STAGE_LABEL[s]}`);
              }}
              onInvoice={createInvoice}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={reduced ? null : undefined}>
          {active ? <CardBody deal={active} invoice={invoiceByDeal.get(active.id)} overlay /> : null}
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
  onEdit,
  onAdd,
  onMove,
  onInvoice,
}: {
  stage: Stage;
  ids: string[];
  byId: Map<string, Deal>;
  total: number;
  currency: Deal['currency'];
  invoiceByDeal: Map<string, Invoice>;
  onEdit: (d: Deal) => void;
  onAdd: () => void;
  onMove: (d: Deal, s: Stage) => void;
  onInvoice: (d: Deal) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const headingId = `col-${stage}`;
  return (
    <section
      role="listitem"
      aria-labelledby={headingId}
      className={`flex min-h-64 snap-start flex-col rounded-2xl border bg-ink-900/50 transition-colors ${
        isOver ? 'border-indigo-400/50 bg-indigo-500/10' : 'border-white/5'
      }`}
    >
      <header className="flex items-center gap-2 px-3 pb-2 pt-3">
        <span aria-hidden="true" className={`size-2 rounded-full ${STAGE_ACCENT[stage]}`} />
        <h2 id={headingId} className="text-sm font-semibold text-white">
          {STAGE_LABEL[stage]}
        </h2>
        <span className="rounded-full bg-white/10 px-1.5 text-xs tabular-nums text-indigo-200" aria-label={`${ids.length} deals`}>
          {ids.length}
        </span>
        <button type="button" className="btn-icon ml-auto size-7" onClick={onAdd} aria-label={`Add deal to ${STAGE_LABEL[stage]}`}>
          <Icon name="plus" />
        </button>
      </header>
      <p className="px-3 pb-2 text-xs tabular-nums text-indigo-300/70">{money(total, currency, { compact: true })}</p>
      <SortableContext id={stage} items={ids} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex flex-1 flex-col gap-2 px-2 pb-2" aria-label={`${STAGE_LABEL[stage]} deals`}>
          {ids.map((id) => {
            const deal = byId.get(id);
            return deal ? (
              <SortableCard
                key={id}
                deal={deal}
                invoice={invoiceByDeal.get(id)}
                onEdit={() => onEdit(deal)}
                onMove={(s) => onMove(deal, s)}
                onInvoice={() => onInvoice(deal)}
              />
            ) : null;
          })}
          {!ids.length && (
            <li className="grid flex-1 place-items-center rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-indigo-300/50">
              Drop a deal here
            </li>
          )}
        </ul>
      </SortableContext>
    </section>
  );
}

function SortableCard({
  deal,
  invoice,
  onEdit,
  onMove,
  onInvoice,
}: {
  deal: Deal;
  invoice?: Invoice;
  onEdit: () => void;
  onMove: (s: Stage) => void;
  onInvoice: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'opacity-30' : ''}
    >
      <CardBody
        deal={deal}
        invoice={invoice}
        handle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            className="btn-icon size-7 shrink-0 cursor-grab touch-none text-indigo-300/60 active:cursor-grabbing"
            aria-label={`Move ${deal.brand}`}
            {...attributes}
            {...listeners}
          >
            <Icon name="grip" />
          </button>
        }
        onEdit={onEdit}
        onMove={onMove}
        onInvoice={onInvoice}
      />
    </li>
  );
}

function CardBody({
  deal,
  invoice,
  handle,
  overlay,
  onEdit,
  onMove,
  onInvoice,
}: {
  deal: Deal;
  invoice?: Invoice;
  handle?: React.ReactNode;
  overlay?: boolean;
  onEdit?: () => void;
  onMove?: (s: Stage) => void;
  onInvoice?: () => void;
}) {
  const today = todayISO();
  const gross = dealGross(deal);
  const net = dealNet(deal);
  const status = invoice ? derivedStatus(invoice, today) : null;
  const exclEnd = exclusivityEnds(deal);
  const exclLeft = exclEnd ? diffDays(today, exclEnd) : null;
  const liveIn = diffDays(today, deal.dueDate);
  const preLive = ['pitched', 'negotiating', 'contracted'].includes(deal.stage);

  return (
    <article
      className={`group relative rounded-xl border bg-ink-850 p-3 text-sm shadow-md shadow-black/20 transition-colors ${
        overlay ? 'border-indigo-400/60 shadow-2xl ring-2 ring-indigo-400/40' : 'border-white/10 hover:border-white/20'
      } ${status === 'overdue' ? 'ring-1 ring-rose-400/40' : ''}`}
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-snug text-white [overflow-wrap:anywhere]">
            {onEdit ? (
              <button type="button" onClick={onEdit} className="rounded text-left hover:text-indigo-200 hover:underline">
                {deal.brand}
              </button>
            ) : (
              deal.brand
            )}
          </h3>
          {deal.campaign && <p className="line-clamp-2 text-xs text-indigo-200/70">{deal.campaign}</p>}
        </div>
        {handle}
      </div>

      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span className="font-semibold text-white">{money(gross, deal.currency)}</span>
        {deal.agencyFeePct > 0 && (
          <span className="text-xs text-indigo-300/70" title="After agency fee">
            net {money(net, deal.currency, { code: false })}
          </span>
        )}
      </p>

      {deal.deliverables.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Deliverables">
          {deal.deliverables.map((d) => (
            <li key={d.id} className="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] text-indigo-100/90">
              {deliverableLabel(d)}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-indigo-300/80">
        {preLive && (
          <span>{liveIn > 0 ? `Goes live in ${liveIn}d` : liveIn === 0 ? 'Goes live today' : `Go-live was ${formatDate(deal.dueDate, true)}`}</span>
        )}
        {deal.usageDays > 0 && <span className="rounded bg-sky-400/10 px-1 text-sky-200">Usage {deal.usageDays}d</span>}
        {exclLeft !== null && exclLeft > 0 && (
          <span className="rounded bg-amber-400/10 px-1 text-amber-200" title={`Exclusive: ${deal.exclusivityCategory || 'category'}`}>
            Exclusive {exclLeft}d left
          </span>
        )}
        {deal.agencyFeePct > 0 && <span className="rounded bg-white/5 px-1">Agency {deal.agencyFeePct}%</span>}
      </div>

      {(status || onInvoice) && !overlay && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/5 pt-2">
          {invoice && status && (
            <a href={`#/invoices/${invoice.id}`} className="rounded-full" aria-label={`Invoice ${invoice.number}, ${status}`}>
              <StatusBadge status={status} detail={status === 'overdue' ? `${daysOverdue(invoice, today)}d` : undefined} />
            </a>
          )}
          {onInvoice && ['delivered', 'contracted', 'invoiced', 'paid'].includes(deal.stage) && (
            <button type="button" onClick={onInvoice} className="text-xs font-medium text-indigo-300 hover:text-white hover:underline">
              {invoice ? 'Open invoice' : 'Create invoice'}
            </button>
          )}
          {onMove && (
            <label className="ml-auto">
              <span className="sr-only">Move {deal.brand} to stage</span>
              <select
                value={deal.stage}
                onChange={(e) => onMove(e.target.value as Stage)}
                className="cursor-pointer rounded-md border border-white/10 bg-ink-900 px-1.5 py-1 text-[11px] text-indigo-200 hover:border-white/20"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </article>
  );
}
