import { useEffect, useRef } from 'react';
import { useRoute, type Route } from './lib/router';
import { Icon, Toaster, type IconName } from './components/ui';
import Dashboard from './views/Dashboard';
import Pipeline from './views/Pipeline';
import Invoices from './views/Invoices';
import InvoiceEditor from './views/InvoiceEditor';
import Settings from './views/Settings';

const NAV: { href: string; label: string; icon: IconName; match: Route['view'][] }[] = [
  { href: '#/', label: 'Dashboard', icon: 'chart', match: ['dashboard'] },
  { href: '#/pipeline', label: 'Pipeline', icon: 'board', match: ['pipeline'] },
  { href: '#/invoices', label: 'Invoices', icon: 'invoice', match: ['invoices', 'invoice'] },
  { href: '#/settings', label: 'Settings', icon: 'gear', match: ['settings'] },
];

const TITLES: Record<Route['view'], string> = {
  dashboard: 'Dashboard',
  pipeline: 'Deal pipeline',
  invoices: 'Invoices & payments',
  invoice: 'Invoice',
  settings: 'Settings & data',
};

export default function App() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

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

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="no-print sr-only z-50 rounded-lg bg-indigo-500 px-3 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-ink-950/80 backdrop-blur-lg">
        <div className="mx-auto flex h-14 max-w-[100rem] items-center gap-4 px-4 sm:px-6">
          <a href="#/" className="flex items-center gap-2 rounded-lg font-semibold tracking-tight text-white">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" />
            <span className="text-lg">Payout</span>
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
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        active ? 'bg-indigo-500/20 text-white' : 'text-indigo-200/80 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon name={n.icon} />
                      {n.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-indigo-200/60 sm:hidden">
            <Icon name="shield" className="size-3.5" /> Stored on this device
          </span>
        </div>
      </header>

      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto w-full max-w-[100rem] flex-1 px-4 pb-28 pt-6 outline-none sm:px-6 sm:pb-12 print:max-w-none print:p-0"
      >
        {route.view === 'dashboard' && <Dashboard />}
        {route.view === 'pipeline' && <Pipeline />}
        {route.view === 'invoices' && <Invoices />}
        {route.view === 'invoice' && <InvoiceEditor id={route.id} />}
        {route.view === 'settings' && <Settings />}
      </main>

      <footer className="no-print mx-auto mb-20 w-full max-w-[100rem] px-4 py-6 text-xs text-indigo-300/60 sm:mb-0 sm:px-6">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <Icon name="shield" className="size-3.5" />
          <span>Data stays in your browser. No account, no server, no tracking.</span>
          <span aria-hidden="true">·</span>
          <span>Built with AI-assisted engineering (Claude Code).</span>
          <span aria-hidden="true">·</span>
          <a className="underline decoration-indigo-400/40 underline-offset-2 hover:text-white" href="https://github.com/muzz56/payout-invoices">
            Source on GitHub
          </a>
        </p>
      </footer>

      {/* mobile tab bar */}
      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg sm:hidden"
      >
        <ul className="grid grid-cols-4">
          {NAV.map((n) => {
            const active = n.match.includes(route.view);
            return (
              <li key={n.href}>
                <a
                  href={n.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
                    active ? 'text-white' : 'text-indigo-300/70'
                  }`}
                >
                  <Icon name={n.icon} className={`size-5 ${active ? 'text-indigo-300' : ''}`} />
                  {n.label}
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
