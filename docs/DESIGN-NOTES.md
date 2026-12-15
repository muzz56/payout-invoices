# Payout design notes

## Critique of v1 (before)

Screenshots: `docs/before/`.

1. **Default "AI app" palette.** Tailwind indigo/violet accents on near-black, with radial glow blobs behind the page. Nothing about it says "creator business".
2. **Letter-in-a-gradient-square logo.** A "P" in an indigo rounded square, reused as the favicon.
3. **No type system.** System UI font for everything, a couple of weights, no display face, no scale. Money figures look the same as labels.
4. **Dashboard = a grid of identical rounded cards.** Four equal stat cards with soft shadows; nothing leads the eye, and the most important fact (who owes you money) sits at the bottom.
5. **Dark only.** There is no designed light theme, and the "paper" invoice preview sits on a dark page with no relationship to it.
6. **Kanban cards are noisy and flat.** Every card carries a stage `<select>`, several pill chips and links; the drag handle is a faint six-dot glyph; dragging has no lift, and dropping has no landing.
7. **The invoice doesn't look like an invoice.** No meta grid (number, dates, terms, reference), weak total hierarchy, no terms block, a "Thank you for the collaboration!" line, and no Letter/A4 proportions.
8. **Low-contrast secondary text.** `indigo-300/60` on dark navy fails WCAG AA for small labels in several places.
9. **Rough interactions.** Deletes use `window.confirm`, toasts can't undo, dates are absolute everywhere ("Nov 17") where "28 days late" is what matters.
10. **Mixed, hand-drawn icons** of uneven stroke quality, including a sparkle icon for "sample data"; no OG image.

## Direction

Editorial, warm and confident: a small-studio ledger rather than a SaaS dashboard. Reference bar: Things, Notion Calendar, read.cv.

## Tokens (single source: `src/index.css`)

| Role | Light | Dark |
|---|---|---|
| Paper (app background) | `#F5F1E8` | `#13110E` |
| Surface (panels) | `#FFFDF9` | `#1C1915` |
| Surface 2 (wells, hover) | `#EFE9DD` | `#26221C` |
| Line / line strong | `#E2DACB` / `#CFC5B3` | `#332E26` / `#4A4337` |
| Ink / ink 2 / ink 3 | `#1D1A16` / `#5E564B` / `#72685B` | `#F2ECE2` / `#B9AF9F` / `#958B7C` |
| Brand (persimmon) | `#C4471A` | `#F07A45` |
| Success / warning / danger / info | `#276C43` / `#8F5206` / `#B3261E` / `#2D6A9F` | `#6BC48F` / `#E5A84B` / `#F2867C` / `#7EB3E6` |
| Chart: paid / outstanding | `#008F80` / `#D9622B` | `#14AB9B` / `#E56A35` |

Chart colors pass the dataviz validator (lightness band, chroma floor, CVD separation, 3:1 contrast) on each theme's surface.

- **Type:** Fraunces (display, figures) + Instrument Sans (UI text), self-hosted via Fontsource. Scale: 12 / 13 / 14 / 16 / 20 / 28 / 40 / 56. Tight tracking on display sizes; `tabular-nums` on every amount.
- **Radius:** 6 (controls), 10 (cards), 14 (panels).
- **Shadow:** warm, low: `0 1px 2px rgb(29 26 22 / .06)`; lifted card `0 16px 32px -12px rgb(29 26 22 / .35)`.
- **Motion:** 140–220ms, `cubic-bezier(.2,.8,.2,1)`; used for lift, drop, sheet-in and toasts only. Off under `prefers-reduced-motion`.
- **Icons:** Lucide, 16px, 1.75 stroke.
- **Logo:** a coin with its slice pulled out ("your cut"), ink body + persimmon slice.
