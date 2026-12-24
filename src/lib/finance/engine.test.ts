import { describe, expect, it } from 'vitest';
import { paydayForMonth } from '../dates';
import {
  buildDueItems,
  buildForecast,
  calculateDebtSummary,
  calculateEMI,
  calculateMonthlyCashFlow,
  calculateRunway,
  findPossibleDuplicatePayment,
  getCreditCardMetrics,
  getLiquidCashBalance,
  getModuleVisibility,
  getTotalBankBalance,
  projectLoan,
} from './engine';
import { addMoney, formatIndianDigits, formatMoney, subMoney } from './money';
import type { AppData, CreditCard, CreditCardStatement, Loan, Payment } from '../../types/finance';

function emptyData(): AppData {
  return {
    version: 1,
    accounts: [],
    balanceHistory: [],
    loans: [],
    creditCards: [],
    statements: [],
    payLater: [],
    payments: [],
    transactions: [],
    recurring: [],
    scenarios: [],
    documents: [],
    auditLog: [],
    syncQueue: [],
    settings: {
      currency: 'INR',
      locale: 'en-IN',
      timezone: 'Asia/Kolkata',
      theme: 'system',
      privacyMode: false,
      lockEnabled: false,
      autoLockMinutes: 10,
      reminders: { enabled: true, daysBefore: 3, timeOfDay: '09:00', mutedLiabilityIds: [] },
      categories: { income: ['Salary'], expense: ['Groceries', 'Dining'] },
      widgets: [],
      isSampleData: false,
      ownerLabel: 'Owner',
    },
  };
}

describe('Decimal-safe money arithmetic & INR formatting', () => {
  it('avoids floating-point drift on 0.1 + 0.2', () => {
    expect(addMoney('0.1', '0.2')).toBe('0.30');
    expect(subMoney('1000.10', '0.30')).toBe('999.80');
  });

  it('formats Indian lakh/crore grouping cleanly', () => {
    expect(formatIndianDigits('125000')).toBe('1,25,000');
    expect(formatIndianDigits('12345678')).toBe('1,23,45,678');
    expect(formatMoney('125000', { currency: 'INR' })).toBe('₹1,25,000');
    expect(formatMoney('125000', { currency: 'INR', privacy: true })).toBe('₹••••');
    expect(formatMoney(undefined, { currency: 'INR' })).toBe('Not entered');
  });
});

describe('EMI and loan amortisation calculations', () => {
  it('computes reducing-balance EMI accurately', () => {
    // ₹10,00,000 @ 10% p.a. for 12 months -> ~₹87,915.89
    const emi = calculateEMI('1000000', '10', 12);
    expect(emi).toBe('87915.89');
  });

  it('handles 0% interest rate cleanly', () => {
    expect(calculateEMI('120000', '0', 12)).toBe('10000.00');
  });

  it('projects amortisation schedule ending at zero balance', () => {
    const loan: Loan = {
      id: 'l1',
      name: 'Personal Loan',
      lender: 'HDFC',
      originalPrincipal: '500000',
      currentOutstanding: '200000',
      interestRate: '12',
      interestMethod: 'reducing',
      emiAmount: '20000',
      emiDueDay: 5,
      status: 'active',
      scheduleConfirmed: true,
      currency: 'INR',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const proj = projectLoan(loan, [], '2026-12-24');
    expect(proj.remainingMonths).toBe(11);
    expect(proj.schedule[proj.schedule.length - 1].closingBalance).toBe('0.00');
    expect(Number(proj.estimatedInterestRemaining)).toBeGreaterThan(0);
  });

  it('reduces tenure and interest when making extra principal payment', () => {
    const loan: Loan = {
      id: 'l1',
      name: 'Car Loan',
      lender: 'ICICI',
      currentOutstanding: '300000',
      interestRate: '10.5',
      interestMethod: 'reducing',
      emiAmount: '12000',
      emiDueDay: 10,
      status: 'active',
      scheduleConfirmed: true,
      currency: 'INR',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const base = projectLoan(loan, [], '2026-12-24');
    const scenario = projectLoan(loan, [], '2026-12-24', {
      oneTimeExtra: '60000',
      oneTimeDate: '2026-12-25',
      monthlyExtra: '2000',
      mode: 'reduce_tenure',
    });
    expect(scenario.remainingMonths!).toBeLessThan(base.remainingMonths!);
    expect(Number(scenario.estimatedInterestRemaining)).toBeLessThan(
      Number(base.estimatedInterestRemaining)
    );
  });

  it('does not fabricate missing interest rate or EMI', () => {
    const incompleteLoan: Loan = {
      id: 'l2',
      name: 'Family Loan',
      lender: 'Relative',
      currentOutstanding: '50000',
      interestMethod: 'unknown',
      status: 'active',
      scheduleConfirmed: false,
      currency: 'INR',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const proj = projectLoan(incompleteLoan, [], '2026-12-24');
    expect(proj.emi).toBeNull();
    expect(proj.expectedClosureDate).toBeNull();
    expect(proj.estimatedInterestRemaining).toBeNull();
    expect(proj.isEstimate).toBe(true);
  });

  it('guards against negative amortisation when EMI <= monthly interest', () => {
    const badLoan: Loan = {
      id: 'l3',
      name: 'Underwater Loan',
      lender: 'Bank',
      currentOutstanding: '1000000',
      interestRate: '18', // ₹15,000/mo interest
      interestMethod: 'reducing',
      emiAmount: '10000',
      emiDueDay: 5,
      status: 'active',
      scheduleConfirmed: true,
      currency: 'INR',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const proj = projectLoan(badLoan, [], '2026-12-24');
    expect(proj.remainingMonths).toBeNull();
    expect(proj.assumptions.some((a) => a.includes('will not close'))).toBe(true);
  });

  it('excludes closed loans from active totals while preserving payment history', () => {
    const data = emptyData();
    data.loans = [
      {
        id: 'active1',
        name: 'Active Loan',
        lender: 'HDFC',
        currentOutstanding: '100000',
        emiAmount: '10000',
        interestMethod: 'reducing',
        status: 'active',
        scheduleConfirmed: true,
        currency: 'INR',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'closed1',
        name: 'Closed Phone Loan',
        lender: 'Bajaj',
        originalPrincipal: '60000',
        currentOutstanding: '0',
        actualClosureDate: '2026-09-15',
        finalPaymentAmount: '5000',
        interestMethod: 'unknown',
        status: 'closed',
        scheduleConfirmed: true,
        currency: 'INR',
        createdAt: '2025-09-01T00:00:00Z',
        updatedAt: '2026-09-15T00:00:00Z',
      },
    ];
    data.payments = [
      {
        id: 'p1',
        liabilityKind: 'loan',
        liabilityId: 'closed1',
        liabilityName: 'Closed Phone Loan',
        amount: '5000',
        currency: 'INR',
        paymentDate: '2026-09-15',
        paymentTime: '14:00',
        kind: 'emi',
        status: 'paid',
        verifiedByLender: false,
        createdAt: '2026-09-15T14:00:00Z',
      },
    ];
    const summary = calculateDebtSummary(data, '2026-12-24');
    expect(summary.activeLoansCount).toBe(1);
    expect(summary.closedLoansCount).toBe(1);
    expect(summary.totalOutstanding).toBe('100000.00');
    expect(summary.totalPaidAllTime).toBe('5000.00');
  });
});

describe('Credit card separate figures & partial payments', () => {
  it('keeps total, statement, minimum due, and remaining separate', () => {
    const card: CreditCard = {
      id: 'c1',
      name: 'Regalia',
      bankName: 'HDFC',
      totalOutstanding: '65000',
      currency: 'INR',
      scheduleConfirmed: true,
      lastUpdatedAt: '2026-12-24T00:00:00Z',
      createdAt: '2025-01-01T00:00:00Z',
    };
    const statements: CreditCardStatement[] = [
      {
        id: 's1',
        cardId: 'c1',
        periodLabel: 'Dec 2026',
        statementDate: '2026-12-10',
        dueDate: '2026-12-30',
        statementBalance: '42000',
        minimumDue: '2100',
        createdAt: '2026-12-10T00:00:00Z',
      },
    ];
    const payments: Payment[] = [
      {
        id: 'p1',
        liabilityKind: 'credit_card',
        liabilityId: 'c1',
        liabilityName: 'Regalia',
        statementId: 's1',
        amount: '10000',
        currency: 'INR',
        paymentDate: '2026-12-18',
        paymentTime: '11:00',
        kind: 'statement',
        status: 'paid',
        verifiedByLender: false,
        createdAt: '2026-12-18T11:00:00Z',
      },
    ];
    const metrics = getCreditCardMetrics(card, statements, payments);
    expect(metrics.totalOutstanding).toBe('65000.00');
    expect(metrics.statementBalance).toBe('42000.00');
    expect(metrics.minimumDue).toBe('2100.00');
    expect(metrics.statementRemaining).toBe('32000.00');
    expect(metrics.minimumDueRemaining).toBe('0.00');
    expect(metrics.isMinimumSatisfied).toBe(true);
    expect(metrics.isStatementCleared).toBe(false);
  });
});

describe('Double-counting prevention & transfers', () => {
  it('excludes internal transfers and debt settlements from expenses', () => {
    const data = emptyData();
    data.transactions = [
      {
        id: 't1',
        type: 'income',
        amount: '95000',
        currency: 'INR',
        date: '2026-12-01',
        time: '10:00',
        category: 'Salary',
        description: 'Monthly salary',
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 't2',
        type: 'transfer',
        amount: '25000',
        currency: 'INR',
        date: '2026-12-02',
        time: '12:00',
        category: 'Transfer',
        description: 'Move to savings',
        accountId: 'a1',
        toAccountId: 'a2',
        createdAt: '2026-12-02T12:00:00Z',
      },
      {
        id: 't3',
        type: 'cc_purchase',
        amount: '4500',
        currency: 'INR',
        date: '2026-12-05',
        time: '19:00',
        category: 'Dining',
        description: 'Dinner on card',
        creditCardId: 'c1',
        createdAt: '2026-12-05T19:00:00Z',
      },
      {
        id: 't4',
        type: 'debt_settlement',
        amount: '20000',
        currency: 'INR',
        date: '2026-12-10',
        time: '15:00',
        category: 'Card bill',
        description: 'Card bill settlement',
        createdAt: '2026-12-10T15:00:00Z',
      },
    ];
    data.payments = [
      {
        id: 'p1',
        liabilityKind: 'credit_card',
        liabilityId: 'c1',
        liabilityName: 'Regalia',
        amount: '20000',
        currency: 'INR',
        paymentDate: '2026-12-10',
        paymentTime: '15:00',
        kind: 'statement',
        status: 'paid',
        verifiedByLender: false,
        createdAt: '2026-12-10T15:00:00Z',
      },
    ];
    const cf = calculateMonthlyCashFlow(data, '2026-12');
    expect(cf.income).toBe('95000.00');
    expect(cf.expenses).toBe('4500.00'); // transfer & debt_settlement NOT counted
    expect(cf.debtPaid).toBe('20000.00');
    expect(cf.netCashFlow).toBe('70500.00');
  });
});

describe('Waterline Runway, Shortfalls, Duplicates & Adaptive Visibility', () => {
  it('detects shortfall date and amount accurately', () => {
    const data = emptyData();
    data.accounts = [
      {
        id: 'a1',
        name: 'HDFC Salary',
        bankName: 'HDFC',
        type: 'salary',
        balance: '15000',
        currency: 'INR',
        lastUpdatedAt: '2026-12-24T00:00:00Z',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    data.loans = [
      {
        id: 'l1',
        name: 'Bike Loan',
        lender: 'Axis',
        currentOutstanding: '80000',
        emiAmount: '25000',
        emiDueDay: 28,
        startDate: '2026-12-01',
        interestMethod: 'reducing',
        status: 'active',
        scheduleConfirmed: true,
        currency: 'INR',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const runway = calculateRunway(data, '2026-12-24', 30);
    expect(runway.isCovered).toBe(false);
    expect(runway.firstShortfallDate).toBe('2026-12-28');
    expect(runway.firstShortfallAmount).toBe('10000.00');
    expect(runway.toArrange).toBe('10000.00');
  });

  it('flags possible duplicate payments within 2 days with matching amount', () => {
    const existing: Payment[] = [
      {
        id: 'p1',
        liabilityKind: 'loan',
        liabilityId: 'l1',
        liabilityName: 'Home Loan',
        amount: '32500',
        currency: 'INR',
        paymentDate: '2026-12-23',
        paymentTime: '10:15',
        kind: 'emi',
        status: 'paid',
        verifiedByLender: false,
        createdAt: '2026-12-23T10:15:00Z',
      },
    ];
    expect(
      findPossibleDuplicatePayment(existing, {
        liabilityId: 'l1',
        amount: '32500.00',
        paymentDate: '2026-12-24',
      })?.id
    ).toBe('p1');
    expect(
      findPossibleDuplicatePayment(existing, {
        liabilityId: 'l1',
        amount: '32500.00',
        paymentDate: '2026-12-28',
      })
    ).toBeUndefined();
  });

  it('hides empty modules in adaptive visibility check', () => {
    const empty = emptyData();
    const vis = getModuleVisibility(empty);
    expect(vis.hasAnyData).toBe(false);
    expect(vis.hasDebts).toBe(false);
    expect(vis.hasAccounts).toBe(false);
    expect(vis.hasCashFlow).toBe(false);
    expect(vis.hasDue).toBe(false);
  });

  it('builds deterministic multi-month forecasts', () => {
    const data = emptyData();
    data.accounts = [
      {
        id: 'a1',
        name: 'Primary',
        bankName: 'SBI',
        type: 'savings',
        balance: '50000',
        currency: 'INR',
        lastUpdatedAt: '2026-12-24T00:00:00Z',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    data.recurring = [
      {
        id: 'r1',
        name: 'Salary',
        kind: 'income',
        amount: '80000',
        category: 'Salary',
        dayOfMonth: 1,
        frequency: 'monthly',
        nextDueDate: '2027-01-01',
        confirmed: true,
        active: true,
        currency: 'INR',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const rows = buildForecast(data, '2026-12-24', 3);
    expect(rows).toHaveLength(3);
    expect(rows[1].income).toBe('80000.00');
  });

  it('respects future loan startDate and solves implied rate to match remainingInstalments', () => {
    const loan: Loan = {
      id: 'cred',
      name: 'Consolidation Loan',
      lender: 'CASH BY CRED',
      originalPrincipal: '120000',
      currentOutstanding: '120000',
      interestMethod: 'reducing',
      startDate: '2027-01-03',
      emiAmount: '5029',
      emiDueDay: 3,
      totalTenureMonths: 36,
      remainingInstalments: 36,
      status: 'active',
      scheduleConfirmed: true,
      currency: 'INR',
      createdAt: '2026-11-30T00:00:00Z',
      updatedAt: '2026-12-24T00:00:00Z',
    };
    const proj = projectLoan(loan, [], '2026-12-25');
    expect(proj.schedule[0].dueDate).toBe('2027-01-03');
    expect(proj.remainingMonths).toBe(36);
    expect(proj.estimatedInterestRemaining).not.toBeNull();
  });

  it('shifts weekend 28th payday to the preceding Friday', () => {
    expect(paydayForMonth('2027-02', 28)).toBe('2027-02-26'); // Feb 28 2027 is Sunday
    expect(paydayForMonth('2026-11', 28)).toBe('2026-11-27'); // Nov 28 2026 is Saturday
    expect(paydayForMonth('2026-12', 28)).toBe('2026-12-28'); // Dec 28 2026 is Monday
  });

  it('excludes deposit reserves (FD/EPFO) from spendable cash while keeping them in total assets', () => {
    const accounts = [
      { id: 's', name: 'Kotak', bankName: 'Kotak', type: 'salary' as const, balance: '2817', currency: 'INR' as const, lastUpdatedAt: '', createdAt: '' },
      { id: 'fd', name: 'FD', bankName: 'FD', type: 'deposit' as const, balance: '100000', currency: 'INR' as const, lastUpdatedAt: '', createdAt: '' },
      { id: 'pf', name: 'EPFO', bankName: 'EPFO', type: 'deposit' as const, balance: '52794', currency: 'INR' as const, lastUpdatedAt: '', createdAt: '' },
    ];
    expect(getLiquidCashBalance(accounts)).toBe('2817.00');
    expect(getTotalBankBalance(accounts)).toBe('155611.00');
  });
});
