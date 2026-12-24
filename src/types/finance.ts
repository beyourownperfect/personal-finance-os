export type TruthKind = 'actual' | 'estimate' | 'forecast' | 'scenario';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type AccountType = 'savings' | 'current' | 'salary' | 'cash' | 'wallet' | 'deposit';

export interface Account {
  id: string;
  name: string;
  bankName: string;
  type: AccountType;
  /** Decimal string, e.g. "125000.50" */
  balance: string;
  openingBalance?: string;
  currency: CurrencyCode;
  notes?: string;
  lastUpdatedAt: string; // ISO timestamp
  createdAt: string;
  isArchived?: boolean;
}

export interface AccountBalanceHistory {
  id: string;
  accountId: string;
  previousBalance: string;
  newBalance: string;
  delta: string;
  kind: 'update' | 'reconcile' | 'payment' | 'income' | 'expense' | 'transfer';
  reason?: string;
  recordedAt: string; // ISO timestamp
}

export type InterestMethod = 'reducing' | 'flat' | 'unknown';

export interface Loan {
  id: string;
  name: string;
  lender: string;
  originalPrincipal?: string; // decimal string
  currentOutstanding?: string; // decimal string
  /** Annual percentage rate, e.g. "10.50" */
  interestRate?: string;
  interestMethod: InterestMethod;
  disbursementDate?: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD
  emiAmount?: string; // decimal string
  emiDueDay?: number; // 1..31
  totalTenureMonths?: number;
  remainingInstalments?: number;
  expectedClosureDate?: string; // YYYY-MM-DD
  actualClosureDate?: string; // YYYY-MM-DD
  finalPaymentAmount?: string;
  processingFees?: string;
  otherCharges?: string;
  status: 'active' | 'closed';
  scheduleConfirmed: boolean;
  notes?: string;
  currency: CurrencyCode;
  createdAt: string;
  updatedAt: string;
}

export interface LoanScheduleRow {
  number: number;
  dueDate: string; // YYYY-MM-DD
  emi: string;
  principal: string;
  interest: string;
  openingBalance: string;
  closingBalance: string;
  status: 'paid' | 'partial' | 'overdue' | 'soon' | 'upcoming';
  paidAmount: string;
  isEstimate: boolean;
}

export interface CreditCardStatement {
  id: string;
  cardId: string;
  periodLabel: string; // e.g. "Dec 2026"
  statementDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  statementBalance: string;
  minimumDue: string;
  notes?: string;
  createdAt: string;
}

export interface CreditCard {
  id: string;
  name: string;
  bankName: string;
  /** Total current balance (unbilled + billed), kept separate from statement balance */
  totalOutstanding: string;
  /** Latest statement balance if entered */
  statementBalance?: string;
  /** Latest minimum amount due if entered */
  minimumDue?: string;
  creditLimit?: string;
  statementDay?: number; // 1..31
  dueDay?: number; // 1..31
  nextDueDate?: string; // YYYY-MM-DD
  currency: CurrencyCode;
  notes?: string;
  scheduleConfirmed: boolean;
  lastUpdatedAt: string;
  createdAt: string;
}

export interface PayLaterInstalment {
  id: string;
  number: number;
  dueDate: string; // YYYY-MM-DD
  amount: string;
  label?: string;
  status: 'paid' | 'upcoming' | 'overdue';
  paidAmount: string;
}

export interface PayLaterAccount {
  id: string;
  provider: string; // e.g. "Amazon Pay Later"
  totalOutstanding: string;
  monthlyDue?: string;
  nextDueDate?: string; // YYYY-MM-DD
  instalments: PayLaterInstalment[];
  scheduleConfirmed: boolean;
  currency: CurrencyCode;
  notes?: string;
  lastUpdatedAt: string;
  createdAt: string;
}

export type LiabilityKind = 'loan' | 'credit_card' | 'pay_later' | 'recurring';

export type PaymentStatus = 'paid' | 'pending' | 'overdue' | 'partial' | 'failed';

export type PaymentKind = 'emi' | 'extra_principal' | 'minimum' | 'statement' | 'instalment' | 'other' | 'bill';

export type PaymentMethod = 'upi' | 'bank_transfer' | 'auto_debit' | 'card' | 'cash' | 'cheque' | 'other';

export interface Payment {
  id: string;
  liabilityKind: LiabilityKind;
  liabilityId: string;
  liabilityName: string;
  statementId?: string;
  instalmentId?: string;
  amount: string; // decimal string
  currency: CurrencyCode;
  paymentDate: string; // YYYY-MM-DD
  paymentTime: string; // HH:mm
  kind: PaymentKind;
  status: PaymentStatus;
  method?: PaymentMethod;
  sourceAccountId?: string;
  reference?: string;
  notes?: string;
  receiptDocId?: string;
  /** Always false for manual entry — distinguishes recorded vs verified */
  verifiedByLender: boolean;
  /** Optional link if this entry is a correction to a previous entry */
  correctsPaymentId?: string;
  isVoided?: boolean;
  createdAt: string;
}

export type TransactionType = 'income' | 'expense' | 'transfer' | 'cc_purchase' | 'debt_settlement' | 'reconcile';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: string; // positive decimal string
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  category: string;
  description: string;
  accountId?: string;
  toAccountId?: string; // for internal transfers
  creditCardId?: string; // for cc_purchase
  linkedPaymentId?: string; // for debt_settlement (never double-counted as expense)
  notes?: string;
  createdAt: string;
}

export interface RecurringObligation {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  amount: string;
  category: string;
  dayOfMonth: number; // 1..31
  frequency: 'monthly' | 'quarterly' | 'yearly';
  nextDueDate: string; // YYYY-MM-DD
  accountId?: string;
  confirmed: boolean;
  active: boolean;
  notes?: string;
  currency: CurrencyCode;
  createdAt: string;
}

export interface Scenario {
  id: string;
  name: string;
  loanId?: string; // undefined = applies globally/selected debt
  oneTimeExtra: string;
  oneTimeDate: string; // YYYY-MM-DD
  monthlyExtra: string;
  newEmi?: string;
  monthlyIncomeDelta?: string;
  mode: 'reduce_tenure' | 'reduce_emi';
  createdAt: string;
}

export interface DocumentAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  linkedKind?: LiabilityKind | 'account' | 'general';
  linkedId?: string;
  notes?: string;
  uploadedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: 'create' | 'update' | 'delete' | 'reconcile' | 'close_loan' | 'correct_payment' | 'restore';
  entityType: string;
  entityId: string;
  summary: string;
  reason?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface SyncItem {
  id: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  status: 'queued' | 'synced' | 'failed' | 'conflict';
  summary: string;
  createdAt: string;
  error?: string;
  localSnapshot?: Record<string, unknown>;
  remoteSnapshot?: Record<string, unknown>;
}

export type WidgetId =
  | 'arrange'
  | 'waterline'
  | 'next_15_days'
  | 'next_payments'
  | 'position'
  | 'debt_trend'
  | 'payoff_horizon'
  | 'this_month';

export interface DashboardWidgetConfig {
  id: WidgetId;
  label: string;
  visible: boolean;
  order: number;
  span: 'compact' | 'wide';
}

export interface ReminderSettings {
  enabled: boolean;
  daysBefore: number;
  timeOfDay: string; // HH:mm
  mutedLiabilityIds: string[];
}

export interface AppSettings {
  currency: CurrencyCode;
  locale: string; // 'en-IN'
  timezone: string; // 'Asia/Kolkata'
  theme: 'system' | 'light' | 'dark';
  privacyMode: boolean;
  lockEnabled: boolean;
  lockHash?: string; // PBKDF2-SHA256 derived salt:hash
  autoLockMinutes: number;
  reminders: ReminderSettings;
  categories: {
    income: string[];
    expense: string[];
  };
  widgets: DashboardWidgetConfig[];
  isSampleData: boolean;
  sampleBannerDismissed?: boolean;
  lastSyncedAt?: string;
  ownerLabel: string;
}

export interface AppData {
  version: number;
  accounts: Account[];
  balanceHistory: AccountBalanceHistory[];
  loans: Loan[];
  creditCards: CreditCard[];
  statements: CreditCardStatement[];
  payLater: PayLaterAccount[];
  payments: Payment[];
  transactions: Transaction[];
  recurring: RecurringObligation[];
  scenarios: Scenario[];
  documents: DocumentAttachment[];
  auditLog: AuditLogEntry[];
  syncQueue: SyncItem[];
  settings: AppSettings;
}

export interface DueItem {
  id: string;
  sourceKey: string;
  dueDate: string; // YYYY-MM-DD
  name: string;
  provider?: string;
  liabilityKind: LiabilityKind;
  liabilityId: string;
  statementId?: string;
  instalmentId?: string;
  expectedAmount: string;
  paidAmount: string;
  remainingAmount: string;
  minimumDueRemaining?: string;
  status: 'paid' | 'partial' | 'overdue' | 'soon' | 'upcoming';
  confirmed: boolean;
  isEstimate: boolean;
  paymentKind: PaymentKind;
  daysFromToday: number;
}

export interface WaterlinePoint {
  date: string; // YYYY-MM-DD
  balance: string; // decimal string
  openingBalance: string;
  outflow: string;
  inflow: string;
  dues: DueItem[];
  incomes: { id: string; name: string; amount: string }[];
  isForecast: boolean;
  isShortfall: boolean;
  shortfallAmount: string;
}

export interface RunwaySummary {
  horizonEndDate: string;
  horizonReason: string;
  currentCash: string;
  totalDue: string;
  unpaidDue: string;
  expectedIncomeInWindow: string;
  leftAfterDues: string;
  toArrange: string;
  isCovered: boolean;
  firstShortfallDate?: string;
  firstShortfallAmount?: string;
  points: WaterlinePoint[];
  excludesUnknownCount: number;
}
