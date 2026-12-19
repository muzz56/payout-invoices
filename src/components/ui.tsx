import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CircleAlert,
  CircleCheck,
  Clock,
  Columns3,
  Copy,
  Download,
  Ellipsis,
  FileText,
  GripVertical,
  Layers,
  LayoutDashboard,
  Lock,
  Mail,
  Monitor,
  Moon,
  PenLine,
  Plus,
  Printer,
  Send,
  Settings2,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { DerivedStatus } from '../types';
import { setPref, useThemePref, type ThemePref } from '../lib/theme';

/* ---------- icons: one family (Lucide), 16px, 1.75 stroke ---------- */

const ICONS = {
  plus: Plus,
  close: X,
  trash: Trash2,
  edit: PenLine,
  grip: GripVertical,
  invoice: FileText,
  print: Printer,
  copy: Copy,
  check: Check,
  send: Send,
  download: Download,
  upload: Upload,
  overview: LayoutDashboard,
  board: Columns3,
  gear: Settings2,
  back: ArrowLeft,
  mail: Mail,
  sample: Layers,
  lock: Lock,
  undo: Undo2,
  alert: CircleAlert,
  done: CircleCheck,
  clock: Clock,
  more: Ellipsis,
  out: ArrowUpRight,
  sun: Sun,
  moon: Moon,
  system: Monitor,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  const C = ICONS[name];
  return <C className={className} strokeWidth={1.75} aria-hidden="true" focusable="false" />;
}

/* ---------- logo: a coin with its slice pulled out ("your cut") ---------- */

export function LogoMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <path d="M14 18V6a12 12 0 1 0 12 12Z" fill="var(--ink)" />
      <path d="M17 15h12A12 12 0 0 0 17 3Z" fill="var(--brand)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className="font-display text-[21px] leading-none font-semibold tracking-[-0.02em] text-ink">Payout</span>
    </span>
  );
}

/* ---------- form field ---------- */

export function Field({
  label,
  hint,
  className = '',
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: (id: string, describedBy?: string) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <p id={hintId} className="mt-1.5 text-[12px] leading-4 text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Number input that selects on focus so typing replaces the value. */
export function NumberInput({
  value,
  onChange,
  min = 0,
  max,
  step = 'any',
  className = '',
  ...rest
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number | 'any';
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'step' | 'type'>) {
  return (
    <input
      type="number"
      inputMode="decimal"
      className={`field num ${className}`}
      value={Number.isFinite(value) ? value : ''}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const n = e.target.valueAsNumber;
        onChange(Number.isFinite(n) ? n : 0);
      }}
      onFocus={(e) => e.currentTarget.select()}
      {...rest}
    />
  );
}

/* ---------- dialog: centered on desktop, bottom sheet on phones ---------- */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      el.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[6px] border border-line bg-surface p-0 text-ink shadow-pop open:animate-sheet sm:my-auto sm:w-[calc(100vw-2rem)] sm:rounded-[3px] ${
        wide ? 'sm:max-w-[760px]' : 'sm:max-w-[480px]'
      }`}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <header className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 sm:px-6">
            <div>
              <h2 id={titleId} className="font-display text-[22px] leading-7 font-semibold tracking-[-0.01em]">
                {title}
              </h2>
              {description && <p className="mt-1 text-[13px] text-ink-2">{description}</p>}
            </div>
            <button type="button" className="btn-icon -mr-2" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </header>
          <div className="overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
          {footer && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-paper/60 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}

/* ---------- toasts (with optional Undo) ---------- */

interface ToastAction {
  label: string;
  run: () => void;
}
interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'error';
  action?: ToastAction;
}
const useToasts = create<{
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}>((set) => ({
  toasts: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.action ? 6000 : 3600);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

export const toast = (text: string, opts: { tone?: Toast['tone']; action?: ToastAction } = {}) =>
  useToasts.getState().push({ text, tone: opts.tone ?? 'ok', action: opts.action });

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex max-w-[calc(100vw-2rem)] animate-rise items-center gap-3 rounded-[2px] bg-ink py-2 pr-2 pl-3.5 text-[14px] text-paper shadow-pop sm:max-w-md"
        >
          <Icon name={t.tone === 'error' ? 'alert' : 'done'} className={`size-4 shrink-0 ${t.tone === 'error' ? 'text-danger-soft' : 'text-success-soft'}`} />
          <span className="min-w-0 flex-1 py-0.5">{t.text}</span>
          {t.action ? (
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-[2px] px-2.5 fine:min-h-9 text-[13px] font-semibold text-brand-soft underline-offset-2 hover:underline"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          ) : (
            <span className="w-1" />
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- status: a rubber stamp ---------- */

const STATUS: Record<DerivedStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'text-ink-2' },
  sent: { label: 'Awaiting payment', cls: 'text-info' },
  overdue: { label: 'Overdue', cls: 'text-danger' },
  paid: { label: 'Paid', cls: 'text-success' },
};

/**
 * True once `value` has changed since the component mounted, so a stamp comes down
 * when a status changes but not when a list first renders.
 */
export function useChangedSinceMount<T>(value: T) {
  const first = useRef<{ v: T; changed: boolean }>({ v: value, changed: false });
  if (!first.current.changed && !Object.is(first.current.v, value)) first.current.changed = true;
  return first.current.changed;
}

export function StatusPill({ status, detail, compact }: { status: DerivedStatus; detail?: string; compact?: boolean }) {
  const s = STATUS[status];
  const changed = useChangedSinceMount(status);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {/* keyed on status: a new status remounts the stamp, which plays stamp-in once */}
      <span key={status} className={`stamp ${s.cls} ${changed ? 'animate-stamp' : ''}`}>
        {compact && status === 'sent' ? 'Sent' : s.label}
      </span>
      {detail && <span className={`num text-[12px] font-medium ${s.cls}`}>{detail}</span>}
    </span>
  );
}

/* ---------- page header ---------- */

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="letterhead-rule mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-5 sm:mb-8 sm:pb-6">
      <div className="max-w-[68ch] min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.025em] text-ink sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2 text-[15px] leading-6 text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- menu (button + popover list of actions) ---------- */

export interface MenuItem {
  label: string;
  icon?: IconName;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  current?: boolean;
}

export function Menu({ label, sections }: { label: string; sections: { title?: string; items: MenuItem[] }[] }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    const onDoc = (e: Event) => {
      if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    const els = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className="relative">
      <button
        ref={btn}
        type="button"
        className="btn-icon"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div
          ref={list}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          className="absolute top-full right-0 z-40 mt-1 w-56 animate-rise rounded-[3px] border border-line bg-surface p-1 shadow-pop"
        >
          {sections.map((g, gi) => (
            <div key={gi} role="group" aria-label={g.title} className={gi ? 'mt-1 border-t border-line pt-1' : ''}>
              {g.title && <p className="eyebrow px-2.5 pt-1.5 pb-1">{g.title}</p>}
              {g.items.map((it) => (
                <button
                  key={it.label}
                  type="button"
                  role="menuitem"
                  disabled={it.disabled}
                  onClick={() => {
                    setOpen(false);
                    btn.current?.focus();
                    it.onSelect();
                  }}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-[2px] px-2.5 text-left text-[14px] outline-none hover:bg-surface-2 focus-visible:bg-surface-2 disabled:cursor-default disabled:opacity-50 fine:min-h-8 ${
                    it.danger ? 'text-danger' : 'text-ink'
                  }`}
                >
                  {it.icon ? <Icon name={it.icon} className="size-4 text-ink-3" /> : <span className="size-4" />}
                  <span className="flex-1">{it.label}</span>
                  {it.current && <Icon name="check" className="size-4 text-brand-strong" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- segmented control ---------- */

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; title?: string; count?: number }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex border-b border-line-strong ${className}`}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.title}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`-mb-px inline-flex min-h-11 min-w-11 flex-auto shrink-0 items-center justify-center gap-1.5 border-b-2 px-3 text-[13px] font-medium whitespace-nowrap fine:min-h-8 fine:min-w-0 ${
            value === o.value ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:border-line-strong hover:text-ink'
          }`}
        >
          {o.label}
          {o.count !== undefined && <span className="num text-[12px] text-ink-3">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function ThemeSwitch() {
  const pref = useThemePref();
  return (
    <Segmented<ThemePref>
      label="Color theme"
      value={pref}
      onChange={setPref}
      className="w-full"
      options={[
        { value: 'light', label: <Icon name="sun" />, title: 'Light theme' },
        { value: 'system', label: <Icon name="system" />, title: 'Match system theme' },
        { value: 'dark', label: <Icon name="moon" />, title: 'Dark theme' },
      ]}
    />
  );
}

/* ---------- money display ---------- */

export function Figure({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-display num font-medium tracking-[-0.02em] ${className}`}>{children}</span>;
}
