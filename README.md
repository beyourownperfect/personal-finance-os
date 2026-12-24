# Personal Finance OS

> **Every rupee has a date.** A private, offline-first, zero-AI Progressive Web Application for managing personal bank accounts, loans, credit cards, pay-later plans, monthly obligations, and deterministic cash-flow projections.

## Highlights
- **Zero AI inside the app** — every number, closure date, shortfall alert, and projection is 100% deterministic (`decimal.js`, never floating-point).
- **Adaptive, template-free UI** — navigation tabs, dashboard strips, and categories only appear when you have real records for them.
- **Signature visualisations**:
  - **Waterline Runway** — cash stepping down at each due payment and rising on income dates, with sun markers sized by amount, hatched shortfall shading, and live day-by-day scrubbing.
  - **The Melt** — stacked loan balances draining to zero with an interactive extra-payment slider and dotted-violet scenario overlay.
  - **Cash Trail** — compact rows displaying the exact cash left after each payment alongside a 2-tap `Record` button.
  - **Instalment Tiles** — one tactile tile per loan EMI on loan detail pages.
- **Truth Grammar** — strict distinction across **Actual** (solid), **Estimate** (hatched + `≈` + assumptions tooltip), **Forecast** (dashed), and **Scenario** (dotted violet, never modifies real records).
- **Fast manual entry** — 2-tap payment recording (`Record` → `Save payment`), prefilled & auto-selected Indian-formatted amount input, duplicate warning, undo toast, receipt attachments, and source account balance sync.
- **Credit cards kept separate** — four distinct figures (Total outstanding, Statement balance, Minimum due remaining, Statement remaining) with visual progress bar and minimum marker.
- **Screenshot-ready Monthly Report** — dedicated Screenshot View hides app chrome, strips account identifiers, repeats period & currency, and supports Privacy Eye masking (`₹••••`).
- **Offline-first & encrypted backups** — IndexedDB persistence, service worker caching, PBKDF2-SHA256 optional app lock, CSV/JSON export, and AES-GCM 256 encrypted backups.

## Quick start
```bash
npm install
npm run dev       # http://localhost:5173
npm test          # Vitest financial calculation suite
npm run build     # Type-check + production PWA bundle
```

## Keyboard shortcuts (Desktop)
- `N` — Add new record
- `P` — Record payment
- `/` — Search loans, cards, accounts

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [FINANCIAL_FORMULAS.md](./FINANCIAL_FORMULAS.md)
- [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md)
- [TESTING_STRATEGY.md](./TESTING_STRATEGY.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)
- [CHANGELOG.md](./CHANGELOG.md)
