# Testing Strategy

## Automated Unit Tests (`npm test`)
Vitest runs `src/lib/finance/engine.test.ts` verifying:
1. Decimal-safe arithmetic (no `0.1 + 0.2` floating-point drift).
2. Indian lakh/crore grouping, privacy masking (`₹••••`), and `"Not entered"` handling.
3. Reducing-balance EMI calculation and 0% flat-rate loans.
4. Loan amortisation schedule closing cleanly at `0.00`.
5. Extra principal & monthly extra payment reducing tenure and interest.
6. Incomplete loan handling (missing rate/EMI never fabricated).
7. Negative amortisation guard when EMI ≤ monthly interest.
8. Closed loans excluded from active debt totals while preserving payment history.
9. Credit card 4 strictly separate balances and partial payment math.
10. Internal transfers and debt settlements excluded from expenses (no double-counting).
11. Waterline Runway shortfall detection date & exact shortfall amount.
12. Possible duplicate payment detection (same liability, matching amount, ±2 days).
13. Adaptive module visibility hiding empty sections.
14. Deterministic multi-month forecasting.

## Verification Checklist
- Run `npm test` — 15/15 green.
- Run `npm run build` — strict TypeScript check (`tsc -b`) + Vite bundle cleanly passes.
- Visually inspect at `360 px`, `768 px`, and `1440 px` in both Light and Dark themes, with Privacy Eye ON and OFF.
