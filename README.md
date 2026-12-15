# Payout

**A private, browser-only deal tracker and invoice builder for creators doing brand and ad deals.**

**Live app: https://muzz56.github.io/payout-invoices/** · [Open with sample data](https://muzz56.github.io/payout-invoices/?demo)

![Payout dashboard: earned vs. outstanding, invoiced by month, revenue by brand and average days to pay](docs/dashboard.jpg)

Data stays in your browser. Built with AI-assisted engineering (Claude Code).

No sign-up, no server, no tracking. Everything is saved in your browser's `localStorage`; export a JSON backup whenever you like.

## What it does

- **Deal pipeline.** A kanban board (Pitched → Negotiating → Contracted → Delivered → Invoiced → Paid) with drag and drop by mouse, touch or keyboard. Each deal holds deliverables (e.g. "1× TikTok 60s video", "2× Instagram Story set"), usage rights and duration, an exclusivity window, and an agency/manager fee so you see your real take-home.
- **Invoice builder.** One click turns a deal into an invoice: line items, tax, percentage or flat discount, USD or CAD, Net 15/30/45 terms, auto-numbering (`PREFIX-YEAR-001`), your logo, and a live preview. "Print / Save PDF" uses `window.print()` with a dedicated light print stylesheet.
- **Payment tracking.** Overdue badges, days outstanding, and a **Copy friendly reminder** button that puts a polite follow-up email on your clipboard (nothing is sent). Marking an invoice sent or paid moves its deal along the pipeline.
- **Dashboard.** Earned vs. outstanding, invoiced by month (paid vs. outstanding), revenue by brand, and average days to pay per brand. Mixed USD/CAD roll up at a rate you set; there are no live lookups.
- **Import / export.** Full JSON backup and restore (replace or merge), plus deals and invoices as CSV that round-trip back in. CSV cells are guarded against spreadsheet formula injection, and every import is validated and sanitized.

## Stack

- React 19 + TypeScript (strict) + Vite
- Tailwind CSS v4
- Zustand with `persist` (localStorage)
- dnd-kit (multi-container sortable, keyboard sensor, screen-reader announcements)
- Hand-rolled, responsive SVG charts with hover/focus tooltips and a table view for each
- GitHub Pages, served from the `gh-pages` branch

## Accessibility and polish

- Responsive from 360px phones to wide desktops (bottom tab bar on mobile, swipeable pipeline columns).
- Keyboard-first: drag handles work with Space + arrow keys, with live announcements; a "move to stage" select on every card as an alternative to dragging; skip link; visible focus rings; native `<dialog>` for focus trapping.
- `prefers-reduced-motion` turns off transitions and drop animations.
- Chart colors validated for color-vision-deficiency separation and 3:1 contrast on the dark surface; every chart has a data table.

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
