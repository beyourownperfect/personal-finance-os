# UI Design System — Deep Water & Calm Ledger

Synthesises a calm, hairline-ledger precision layout with the poetic deep-cobalt **Waterline** visual identity.

## Colour Tokens
| Token | Light | Dark | Usage |
|---|---|---|---|
| `canvas` | `#EFF2FA` | `#090E26` | Page background |
| `surface` | `#FFFFFF` | `#111938` | Primary panels, header |
| `elevated` | `#F5F7FD` | `#172149` | Subtle wells, hover states |
| `ink` | `#0E1542` | `#EEF1FF` | Primary text |
| `muted` | `#55607D` | `#9BA7CB` | Secondary text, labels |
| `line` | `#D9DFEE` | `#24305A` | Hairline dividers |
| `water` | `#2A41E8` | `#6278FF` | Primary actions, water series |
| `deep` | `#182398` | `#2432A8` | Brand mark, actual today stroke |
| `paid` | `#0A7A5F` | `#3DD4AE` | Settled, income |
| `sun` / `sun-ink` | `#F6AA1C` / `#8A5600` | `#F5B949` / `#F7C768` | Due within 7 days |
| `overdue` | `#C62843` | `#FF758B` | Overdue, shortfall |
| `scenario` | `#733EC7` | `#BE9AFF` | What-if overlays |

## Typography
- **Display & page headlines**: `Bricolage Grotesque` (weights 500–800), tight tracking (`-0.02em`).
- **Body, tables & money**: `IBM Plex Sans` with `tabular-nums` (`font-variant-numeric: tabular-nums`), verified `₹` glyph rendering.

## Truth Grammar
- **Actual**: solid strokes, plain value.
- **Estimate**: hatched badge, `≈` prefix, interactive assumptions tooltip.
- **Forecast**: dashed stroke, `≈` prefix.
- **Scenario**: dotted violet line, violet badge (`Scenario · does not modify real records`).
- **Unknown**: `"Not entered"` with inline `Add` action (never `₹0`).

## Responsive Shell
- **Phone (`<600px`)**: bottom bar (`Home`, `Due`, `＋`, `Debts`, `More`), 1-column flow, compact 14-day Waterline.
- **Tablet & Desktop (`≥600px`)**: zero sidebar; sticky 64 px top bar with adaptive tabs (`Home`, `Due`, `Debts`, `Money`, `Analytics`), `＋ Add`, Search (`/`), Privacy Eye, Theme toggle, Sync pill, and Profile menu.
