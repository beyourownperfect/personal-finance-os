# Architecture

Personal Finance OS is structured as a **local-first modular monolith** PWA built with React 19, TypeScript, Vite, Tailwind CSS v3, and `decimal.js`.

## Layers
1. **Domain types** (`src/types/finance.ts`): Strict TypeScript models representing accounts, balance history, loans, credit cards, statements, pay-later plans, payments, transactions, recurring obligations, scenarios, documents, audit logs, and sync items. All monetary amounts are stored as decimal strings (`"125000.00"`).
2. **Date & money primitives** (`src/lib/dates.ts`, `src/lib/finance/money.ts`): Timezone-safe `YYYY-MM-DD` calendar math (`Asia/Kolkata` default) and arbitrary-precision `decimal.js` wrappers with Indian lakh/crore grouping and privacy masking.
3. **Deterministic finance engine** (`src/lib/finance/engine.ts`): Pure, side-effect-free calculation functions (EMI, amortisation, credit-card separation, consolidated dues, Waterline Runway, Melt curves, cash flow, forecasts, duplicate detection, and adaptive module visibility).
4. **Repository & crypto layer** (`src/lib/storage/repository.ts`): IndexedDB primary store with localStorage fallback mirror, AES-GCM 256 encrypted backup export/import, PBKDF2-SHA256 passcode hashing, and CSV generator. Swapping in a PostgreSQL/Supabase adapter only requires replacing the load/save/sync methods inside this layer.
5. **State & orchestration** (`src/context/FinanceContext.tsx`): React context managing hydrated state, undo snapshots, automatic audit log generation, online/offline status, theme, privacy mode, app lock, and keyboard shortcuts.
6. **Adaptive UI shell & bespoke visuals** (`src/components/`, `src/pages/`): Sticky 64 px top bar on tablet/desktop (zero sidebar), bottom bar on phone (`<600px`), interactive SVG `Waterline` and `MeltChart`, `CashTrailRow`, `PayoffHorizon`, `Instalment Tiles`, and all 20 screens/flows.
