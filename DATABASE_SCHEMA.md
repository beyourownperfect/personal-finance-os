# Database Schema

All records are versioned inside `AppData` (`version: 1`) and persisted in IndexedDB (`personal-finance-os-db`, object store `state`). The schema maps directly 1:1 to normalized PostgreSQL tables for future multi-device sync.

| Entity | Key Fields | Integrity Rules |
|---|---|---|
| `Account` | `id`, `name`, `bankName`, `type`, `balance`, `openingBalance?`, `currency`, `lastUpdatedAt` | Balance stored as decimal string; stale badge after 14 days |
| `AccountBalanceHistory` | `id`, `accountId`, `previousBalance`, `newBalance`, `delta`, `kind`, `reason`, `recordedAt` | Append-only history for updates, reconciliations, transfers, payments |
| `Loan` | `id`, `name`, `lender`, `originalPrincipal?`, `currentOutstanding?`, `interestRate?`, `interestMethod`, `emiAmount?`, `emiDueDay?`, `status`, `scheduleConfirmed` | Partial entry allowed; closed loans keep history and drop from active totals |
| `CreditCard` | `id`, `name`, `bankName`, `totalOutstanding`, `statementBalance?`, `minimumDue?`, `nextDueDate?`, `scheduleConfirmed` | Total, statement, and minimum due never conflated |
| `CreditCardStatement` | `id`, `cardId`, `periodLabel`, `statementDate`, `dueDate`, `statementBalance`, `minimumDue` | Linked payments tracked against specific statement |
| `PayLaterAccount` | `id`, `provider`, `totalOutstanding`, `monthlyDue?`, `nextDueDate?`, `instalments[]` | Supports arbitrary future providers & instalment timelines |
| `Payment` | `id`, `liabilityKind`, `liabilityId`, `amount`, `paymentDate`, `paymentTime`, `kind`, `status`, `verifiedByLender`, `isVoided?` | `verifiedByLender` always `false` for manual entry; voiding preserves history |
| `Transaction` | `id`, `type`, `amount`, `date`, `time`, `category`, `accountId?`, `toAccountId?`, `creditCardId?` | `transfer` and `debt_settlement` excluded from expense totals |
| `RecurringObligation` | `id`, `name`, `kind`, `amount`, `dayOfMonth`, `frequency`, `confirmed`, `active` | Unconfirmed schedules trigger no reminders |
| `Scenario` | `id`, `name`, `loanId?`, `oneTimeExtra`, `monthlyExtra`, `newEmi?`, `mode` | Completely isolated from actual records |
| `DocumentAttachment` | `id`, `name`, `mimeType`, `sizeBytes`, `dataUrl`, `linkedKind?`, `linkedId?` | Stored locally in IndexedDB |
| `AuditLogEntry` | `id`, `timestamp`, `action`, `entityType`, `entityId`, `summary`, `reason?`, `before?`, `after?` | Read-only immutable log of edits, closures, reconciliations & restores |
| `SyncItem` | `id`, `entityType`, `entityId`, `operation`, `status`, `localSnapshot?`, `remoteSnapshot?` | Queue for future remote backend sync & conflict resolution |
