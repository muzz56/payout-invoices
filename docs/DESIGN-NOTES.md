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

| Role | Light (cream paper) | Dark (espresso) |
|---|---|---|
| Paper (app background) | `#F6F1E7` | `#15100B` |
| Surface (panels) | `#FFFCF5` | `#1E1812` |
| Surface 2 (wells, hover) | `#EEE7D8` | `#29211A` |
| Line / line strong | `#E3DAC9` / `#CDC1AB` | `#382D22` / `#504131` |
| Ink / ink 2 / ink 3 | `#17140F` / `#5A5244` / `#6E6555` | `#F4EDE0` / `#C3B6A3` / `#9D907D` |
| Brand (marigold): fill / text on fill | `#F2A900` / ink `#17140F` (9.1:1) | `#F5B52A` / `#1A1206` (10.2:1) |
| Brand strong (accent as text, icons, focus ring) | `#8A5A00` (5.3:1 on paper) | `#F5B52A` |
| Success / warning / danger / info | `#276C43` / `#A2480C` / `#B3261E` / `#2D6A9F` | `#6BC48F` / `#F0955A` / `#F2867C` / `#7EB3E6` |
| Chart: paid / outstanding | `#008F80` / `#D9622B` | `#14AB9B` / `#E56A35` |

Marigold is too light to carry text on cream (1.8:1), so it is only ever a fill with ink-black text on it; anywhere the accent has to be read as text, an icon or a focus ring, the darker "brand strong" step is used. Every text token is AA (4.5:1) on paper, surface and surface 2 in both themes, and each status colour is AA on its own soft background. The portfolio owns indigo/lavender/gold, so Payout uses no indigo or violet anywhere and its dark mode is a warm espresso brown-black, not a blue-black.

Chart colors pass the dataviz validator (lightness band, chroma floor, CVD separation, 3:1 contrast) on each theme's surface.

- **Type:** Fraunces (display, figures) + Instrument Sans (UI text), self-hosted via Fontsource. Scale: 12 / 13 / 14 / 16 / 20 / 28 / 40 / 56. Tight tracking on display sizes; `tabular-nums` on every amount.
- **Radius:** 6 (controls), 10 (cards), 14 (panels).
- **Shadow:** warm, low: `0 1px 2px rgb(29 26 22 / .06)`; lifted card `0 16px 32px -12px rgb(29 26 22 / .35)`.
- **Motion:** 140–220ms, `cubic-bezier(.2,.8,.2,1)`; used for lift, drop, sheet-in and toasts only. Off under `prefers-reduced-motion`.
- **Icons:** Lucide, 16px, 1.75 stroke.
- **Logo:** a coin with its slice pulled out ("your cut"), ink body + marigold slice.
