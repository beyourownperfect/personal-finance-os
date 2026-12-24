# API & Repository Interface Documentation

Personal Finance OS v1.0 runs **100% locally** in the browser with IndexedDB persistence, exposing a clean typed service & repository boundary inside `src/context/FinanceContext.tsx` and `src/lib/storage/repository.ts`.

## Local Storage Repository (`src/lib/storage/repository.ts`)
- `loadAppData(): Promise<AppData>` — reads versioned state from IndexedDB with localStorage fallback mirror.
- `saveAppData(data: AppData): Promise<'saved' | 'local-only'>` — persists versioned state.
- `hashPasscode(passcode: string): Promise<string>` — PBKDF2-SHA256 (100,000 iterations, random 16-byte salt).
- `verifyPasscode(passcode: string, stored: string): Promise<boolean>`
- `encryptBackup(data: AppData, passphrase: string): Promise<string>` — AES-GCM 256 encrypted JSON envelope (`pfos-encrypted-backup-v1`).
- `decryptBackup(rawJson: string, passphrase: string): Promise<AppData>`
- `arrayToCSV(headers, rows): string`

## Deterministic Calculation API (`src/lib/finance/engine.ts`)
- `calculateEMI(principal, annualRatePercent, tenureMonths): string`
- `projectLoan(loan, payments, today, extraParams?): LoanProjectionSummary`
- `getCreditCardMetrics(card, statements, payments): CreditCardMetrics`
- `buildDueItems(data, fromISO, toISO, today): DueItem[]`
- `calculateRunway(data, today, horizonDays, options?): RunwaySummary`
- `calculateDebtSummary(data, today): DebtSummary`
- `buildMeltSeries(loans, payments, today, extraScenario?, maxMonths?): MeltSeriesResult`
- `calculateMonthlyCashFlow(data, ym): MonthlyCashFlowSummary`
- `buildForecast(data, today, monthsAhead, enabledRecurringIds?, extraIncome?, oneTimeOutflow?): ForecastMonthRow[]`
- `findPossibleDuplicatePayment(payments, candidate): Payment | undefined`
- `getModuleVisibility(data): ModuleVisibility`

## Future Remote Backend Integration
To connect PostgreSQL / Supabase later, implement an adapter behind `loadAppData` / `saveAppData` and drain `data.syncQueue` through your authenticated REST or RPC endpoints. No UI or financial calculation code needs to change.
