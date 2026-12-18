import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useRoute, type Route } from './lib/router';
import { useStore } from './store';
import { derivedStatus } from './lib/calc';
import { todayISO } from './lib/format';
import { Icon, ThemeSwitch, Toaster, Wordmark, type IconName } from './components/ui';
import Dashboard from './views/Dashboard';
import Invoices from './views/Invoices';
import { InvoiceEditor, Pipeline, Settings, prefetchViews } from './lib/views';

const NAV: { href: string; label: string; short: string; icon: IconName; match: Route['view'][] }[] = [
  { href: '#/', label: 'Overview', short: 'Overview', icon: 'overview', match: ['dashboard'] },
  { href: '#/pipeline', label: 'Pipeline', short: 'Pipeline', icon: 'board', match: ['pipeline'] },
  { href: '#/invoices', label: 'Invoices', short: 'Invoices', icon: 'invoice', match: ['invoices', 'invoice'] },
  { href: '#/settings', label: 'Settings', short: 'Settings', icon: 'gear', match: ['settings'] },
];

const TITLES: Record<Route['view'], string> = {
  dashboard: 'Overview',
  pipeline: 'Pipeline',
  invoices: 'Invoices',
  invoice: 'Invoice',
  settings: 'Settings',
};

function useCounts() {
  const deals = useStore((s) => s.deals);
  const invoices = useStore((s) => s.invoices);
  return useMemo(() => {
    const today = todayISO();
    return {
      open: deals.filter((d) => d.stage !== 'paid').length,
      overdue: invoices.filter((i) => derivedStatus(i, today) === 'overdue').length,
    };
  }, [deals, invoices]);
}

export default function App() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  const counts = useCounts();

  useEffect(prefetchViews, []);

  // On route change: update the tab title and move focus to the page for screen-reader users.
  useEffect(() => {
    document.title = `${TITLES[route.view]} · Payout`;
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [route.view, route.view === 'invoice' ? route.id : '']);

  const badge = (href: string) =>
    href === '#/invoices' && counts.overdue ? (
      <span className="num ml-auto rounded-[2px] bg-danger-soft px-1.5 text-[12px] font-semibold text-danger" aria-label={`${counts.overdue} overdue`}>
        {counts.overdue}
      </span>
    ) : href === '#/pipeline' && counts.open ? (
      <span className="num ml-auto text-[12px] text-ink-3" aria-label={`${counts.open} open deals`}>
        {counts.open}
      </span>
    ) : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="no-print sr-only z-50 rounded-[2px] bg-ink px-4 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:inline-flex focus:min-h-11 focus:items-center"
      >
        Skip to content
      </a>

      {/* desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-paper px-4 pt-6 pb-5 lg:flex">
        <a href="#/" className="mb-8 rounded-[2px] px-2" aria-label="Payout overview">
          <Wordmark />
        </a>
        <nav aria-label="Main">
          <ul className="space-y-0.5">
            {NAV.map((n) => {
              const active = n.match.includes(route.view);
              return (
                <li key={n.href}>
                  <a
                    href={n.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex h-9 items-center gap-2.5 rounded-r-[2px] px-2.5 text-[14px] font-medium ${
                      active ? 'bg-surface text-ink shadow-[inset_2px_0_0_var(--ink),0_1px_0_rgb(var(--shadow-color)/0.06)]' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
                    <Icon name={n.icon} className={`size-4 ${active ? 'text-brand-strong' : ''}`} />
                    {n.label}
                    {badge(n.href)}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-auto space-y-4">
          <div className="rounded-[3px] border border-line p-3 text-[12px] leading-[18px] text-ink-2">
            <p className="flex items-center gap-1.5 font-medium text-ink">
              <Icon name="lock" className="size-3.5" /> Stays on this device
            </p>
            <p className="mt-1">No account, no server. Export a backup from Settings now and then.</p>
          </div>
          <ThemeSwitch />
          <p className="px-1 text-[12px] leading-[18px] text-ink-3">
            Data stays in your browser. Built with AI-assisted engineering (Claude Code).{' '}
            <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" href="https://github.com/muzz56/payout-invoices">
              Source
            </a>
          </p>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        {/* tablet / phone top bar */}
        <header className="no-print sticky top-0 z-30 border-b border-line bg-paper lg:hidden">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <a href="#/" className="-my-1.5 flex min-h-11 items-center rounded-[2px]" aria-label="Payout overview">
              <Wordmark />
            </a>
            <nav aria-label="Main" className="ml-auto hidden sm:block">
              <ul className="flex items-center gap-1">
                {NAV.map((n) => {
                  const active = n.match.includes(route.view);
                  return (
                    <li key={n.href}>
                      <a
                        href={n.href}
                        aria-current={active ? 'page' : undefined}
                        className={`flex h-9 items-center gap-2 px-3 text-[14px] font-medium ${
                          active ? 'text-ink shadow-[inset_0_-2px_0_var(--ink)]' : 'text-ink-2 hover:text-ink hover:shadow-[inset_0_-2px_0_var(--line-strong)]'
                        }`}
                      >
                        {n.label}
                        {n.href === '#/invoices' && counts.overdue > 0 && (
                          <span className="num rounded-[2px] bg-danger-soft px-1.5 text-[12px] font-semibold text-danger">{counts.overdue}</span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="ml-auto w-[132px] sm:ml-2 sm:w-[120px]">
              <ThemeSwitch />
            </div>
          </div>
        </header>

        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-28 outline-none [view-transition-name:page] sm:px-6 sm:pt-8 lg:px-10 lg:pt-10 lg:pb-16 print:max-w-none print:p-0"
        >
          <Suspense fallback={null}>
            {route.view === 'dashboard' && <Dashboard />}
            {route.view === 'pipeline' && <Pipeline />}
            {route.view === 'invoices' && <Invoices />}
            {route.view === 'invoice' && <InvoiceEditor id={route.id} />}
            {route.view === 'settings' && <Settings />}
          </Suspense>
        </main>

        <footer className="no-print mx-auto mb-24 w-full max-w-[1320px] px-4 pb-6 text-[12px] text-ink-3 sm:mb-0 sm:px-6 lg:hidden">
          Data stays in your browser. Built with AI-assisted engineering (Claude Code).{' '}
          <a className="underline decoration-line-strong underline-offset-2 hover:text-ink" href="https://github.com/muzz56/payout-invoices">
            Source on GitHub
          </a>
        </footer>
      </div>

      {/* phone tab bar */}
      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <ul className="grid grid-cols-4">
          {NAV.map((n) => {
            const active = n.match.includes(route.view);
            return (
              <li key={n.href}>
                <a
                  href={n.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? 'text-ink shadow-[inset_0_2px_0_var(--ink)]' : 'text-ink-3'}`}
                >
                  <Icon name={n.icon} className={`size-5 ${active ? 'text-brand-strong' : ''}`} />
                  {n.short}
                  {n.href === '#/invoices' && counts.overdue > 0 && (
                    <span className="num absolute top-2 left-[calc(50%+6px)] rounded-[2px] bg-danger px-1 text-[10px] leading-4 font-semibold text-surface">
                      {counts.overdue}
                    </span>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <Toaster />
    </div>
  );
}
