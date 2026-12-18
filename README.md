# Payout

**A private, browser-only deal tracker and invoice builder for creators doing brand and ad deals.**

**Live app: https://muzz56.github.io/payout-invoices/** · [Open with sample data](https://muzz56.github.io/payout-invoices/?demo)

![Payout overview: earned vs. outstanding, what needs attention, and invoiced by month](docs/after/dashboard-1440.jpg)

Data stays in your browser. Built with AI-assisted engineering (Claude Code).

No sign-up, no server, no tracking. Everything is saved in your browser's `localStorage`; export a JSON backup whenever you like.

## What it does

- **Deal pipeline.** A kanban board (Pitched → Negotiating → Contracted → Delivered → Invoiced → Paid) with drag and drop by mouse, touch or keyboard. Cards lift and tilt when picked up and settle when dropped; each column shows its count and total. Each deal holds deliverables (e.g. "1× TikTok 60s video", "2× Instagram Story set"), usage rights and duration, an exclusivity window, and an agency or manager fee so you see your real take-home.
- **Invoice builder.** One click turns a deal into an invoice: line items, tax, percentage or flat discount, USD or CAD, Net 15/30/45 terms, the brand's PO number, auto-numbering (`PREFIX-YEAR-001`), your logo, and a live preview on a US Letter page. "Print or save PDF" uses `window.print()` with a print stylesheet, so the PDF has a letterhead, billed-to and details block, totals, a "How to pay" block and your terms.
- **Payment tracking.** Overdue invoices float to the top with days late. A **Copy reminder** button puts a polite follow-up email on your clipboard (nothing is sent). Marking an invoice sent or paid moves its deal along the pipeline.
- **Overview.** Earned vs. outstanding, a "needs your attention" list (overdue, due this week, drafts, delivered but not invoiced), invoiced by month, revenue by brand, and average days to get paid per brand. Mixed USD/CAD roll up at a rate you set; there are no live lookups.
- **Import and export.** Full JSON backup and restore (replace or merge), plus deals and invoices as CSV that round-trip back in. CSV cells are guarded against spreadsheet formula injection, and every import is validated and sanitized.
- **Undo everywhere.** Moving, deleting, marking paid, importing and clearing data all show a toast with Undo.

## Design

Payout has its own identity rather than a stock dashboard look: ink black on cream paper with a marigold accent and an espresso-brown dark mode, Fraunces for headings and figures, Instrument Sans for the interface, and a pie-slice logo mark. It opens in the dark theme; light (or following your system setting) is one click away and remembered. Both themes are designed separately and checked for WCAG AA contrast. The full critique, tokens and decisions are in [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md).

| Before | After |
| --- | --- |
| ![Old dashboard](docs/before/dashboard-1440.jpg) | ![New overview](docs/after/dashboard-1440.jpg) |
| ![Old pipeline](docs/before/pipeline-1440.jpg) | ![New pipeline](docs/after/pipeline-1440.jpg) |
| ![Old invoice editor](docs/before/invoice-1440.jpg) | ![New invoice editor](docs/after/invoice-1440.jpg) |

| Printed invoice | Dark theme | Phone |
| --- | --- | --- |
| ![Printed invoice on US Letter](docs/after/invoice-print.jpg) | ![Pipeline in the dark theme](docs/after/pipeline-dark-1440.jpg) | ![Overview at 375px](docs/after/dashboard-375.jpg) |

## Stack

- React 19 + TypeScript (strict) + Vite
- Tailwind CSS v4 with design tokens as CSS variables (light and dark)
- Fraunces and Instrument Sans, self-hosted via Fontsource
- Lucide icons
- Zustand with `persist` (localStorage)
- dnd-kit (multi-container sortable, keyboard sensor, screen-reader announcements, custom drop animation)
- Hand-rolled, responsive SVG charts with hover and focus tooltips and a table view for each
- GitHub Pages, served from the `gh-pages` branch

## Design: paper and document

Invoicing should feel like real paperwork. Fraunces headings over Instrument Sans with tabular figures for money; warm paper in light, espresso in dark (the default), with a pre-rendered grain tile rather than a live filter. Invoices are sheets on a small stack that lift on hover, status is a rubber stamp that comes down once when it changes, pipeline stages are file folders holding index cards, buttons are square ink outlines with a pressed state, and moving between screens turns the page (View Transitions where supported). Motion is transform and opacity only.

## Accessibility and polish

- Responsive from 360px phones to wide desktops (bottom tab bar on phones, swipeable pipeline columns, Edit/Preview switch on the invoice screen).
- Keyboard-first: drag handles work with Space and arrow keys, with live announcements; every card also has a menu with "Move to"; `N` starts a new deal or invoice; skip link; visible focus rings; native `<dialog>` for focus trapping.
- 44px touch targets on any touch screen, phones and tablets alike (controls only get compact with a mouse or trackpad); whole pipeline cards and overview rows are tappable.
- `prefers-reduced-motion` turns off transitions and the lift and drop animations.
- Motion is transform and opacity only (the lifted shadow and landing ring fade on pseudo-elements), with no blur layers, so scrolling stays at 60fps on a 4x-throttled phone CPU.
- Lighthouse on the live site: 100 for accessibility, best practices and SEO, and 98+ for performance on mobile and desktop. A first visit gets the welcome screen straight from the HTML: `npm run build` renders it with React's server renderer (`scripts/prerender.mjs`), inlines the stylesheet and lets the app hydrate it in place, so it paints as soon as the page arrives, even on a slow phone connection. Returning visitors, deep links and `?demo` skip it. Until the web fonts arrive, local fallbacks scaled to the same metrics hold the layout, so the swap moves nothing. The two Latin font files are preloaded at low priority; the pipeline, invoice editor and settings are split into their own chunks, preloaded when you land on them and fetched in idle time otherwise.
- Chart colors validated for color-vision-deficiency separation and contrast in both themes; every chart has a data table.

## Run locally

```bash
npm install
npm run dev
```

`npm run build` type-checks and builds to `dist/`. Add `?demo` to the URL to start with fictional sample data. All brands, people and amounts in the sample data are made up.

## Deploy

GitHub Pages serves the `gh-pages` branch, which holds only the built `dist/` output. To publish a new version:

```bash
npm run deploy
```

This builds the app and force-pushes `dist/` to `gh-pages` using your usual git credentials. Vite's `base` is `/payout-invoices/` to match the Pages URL.
