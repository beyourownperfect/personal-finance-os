import Decimal from 'decimal.js';
import type {
  Account,
  AppData,
  CreditCard,
  CreditCardStatement,
  DueItem,
  Loan,
  LoanScheduleRow,
  PayLaterAccount,
  Payment,
  RecurringObligation,
  RunwaySummary,
  Scenario,
  WaterlinePoint,
} from '../../types/finance';
import {
  addDays,
  addMonths,
  diffDays,
  dueDateForMonth,
  monthKey,
  nextOccurrenceFromDay,
  paydayForMonth,
  shiftMonthKey,
} from '../dates';
import { addMoney, clampMinZero, D, subMoney, toMoneyString } from './money';

/**
 * Computes standard reducing-balance monthly EMI:
 * EMI = P * r * (1+r)^n / ((1+r)^n - 1)
 */
export function calculateEMI(
  principal: string | number | Decimal,
  annualRatePercent: string | number | Decimal,
  tenureMonths: number
): string {
  const P = D(principal);
  const n = Math.max(1, Math.round(tenureMonths));
  const annual = D(annualRatePercent);
  if (P.lte(0)) return '0.00';
  if (annual.lte(0)) return toMoneyString(P.div(n));

  const r = annual.div(1200);
  const factor = r.plus(1).pow(n);
  const emi = P.mul(r).mul(factor).div(factor.minus(1));
  return toMoneyString(emi);
}

export interface LoanProjectionSummary {
  loanId: string;
  currentBalance: string;
  emi: string | null;
  remainingMonths: number | null;
  estimatedInterestRemaining: string | null;
  totalRemainingRepayment: string | null;
  expectedClosureDate: string | null;
  isEstimate: boolean;
  assumptions: string[];
  schedule: LoanScheduleRow[];
}

/**
 * Projects remaining amortisation schedule for an active loan.
 * Respects incomplete loan records without fabricating missing interest rates.
 */
export function projectLoan(
  loan: Loan,
  payments: Payment[],
  today: string,
  extraParams?: {
    oneTimeExtra?: string;
    oneTimeDate?: string;
    monthlyExtra?: string;
    newEmi?: string;
    mode?: 'reduce_tenure' | 'reduce_emi';
  }
): LoanProjectionSummary {
  const loanPayments = payments.filter(
    (p) => !p.isVoided && p.liabilityKind === 'loan' && p.liabilityId === loan.id && p.status !== 'failed'
  );

  const assumptions: string[] = [];
  if (loan.status === 'closed') {
    return {
      loanId: loan.id,
      currentBalance: '0.00',
      emi: loan.emiAmount ?? null,
      remainingMonths: 0,
      estimatedInterestRemaining: '0.00',
      totalRemainingRepayment: '0.00',
      expectedClosureDate: loan.actualClosureDate ?? loan.expectedClosureDate ?? null,
      isEstimate: false,
      assumptions: ['Loan is marked closed.'],
      schedule: [],
    };
  }

  const hasOutstanding = loan.currentOutstanding !== undefined && loan.currentOutstanding !== '';
  const hasEmi = loan.emiAmount !== undefined && loan.emiAmount !== '';
  const hasRate = loan.interestRate !== undefined && loan.interestRate !== '';

  if (!hasOutstanding) {
    assumptions.push('Current outstanding principal is not entered.');
    if (hasEmi && loan.remainingInstalments) {
      const rem = toMoneyString(D(loan.emiAmount).mul(loan.remainingInstalments));
      const nextDue = loan.emiDueDay ? nextOccurrenceFromDay(today, loan.emiDueDay) : addMonths(today, 1);
      return {
        loanId: loan.id,
        currentBalance: '0.00',
        emi: loan.emiAmount!,
        remainingMonths: loan.remainingInstalments,
        estimatedInterestRemaining: null,
        totalRemainingRepayment: rem,
        expectedClosureDate: addMonths(nextDue, Math.max(0, loan.remainingInstalments - 1), loan.emiDueDay),
        isEstimate: true,
        assumptions: [...assumptions, 'Total remaining computed strictly from EMI × remaining instalments.'],
        schedule: [],
      };
    }
    return {
      loanId: loan.id,
      currentBalance: '0.00',
      emi: loan.emiAmount ?? null,
      remainingMonths: loan.remainingInstalments ?? null,
      estimatedInterestRemaining: null,
      totalRemainingRepayment: null,
      expectedClosureDate: loan.expectedClosureDate ?? null,
      isEstimate: true,
      assumptions,
      schedule: [],
    };
  }

  let balance = D(loan.currentOutstanding);
  let annualRate = hasRate ? D(loan.interestRate) : new Decimal(0);
  let monthlyRate = loan.interestMethod === 'flat' ? new Decimal(0) : annualRate.div(1200);
  const baseEmi = extraParams?.newEmi && D(extraParams.newEmi).gt(0)
    ? D(extraParams.newEmi)
    : hasEmi
      ? D(loan.emiAmount)
      : loan.remainingInstalments && loan.remainingInstalments > 0
        ? D(calculateEMI(balance, annualRate, loan.remainingInstalments))
        : new Decimal(0);

  // If rate is missing but balance, EMI, and remainingInstalments are known and EMI*n > balance,
  // solve implied monthly reducing rate via bisection so schedule length matches remainingInstalments.
  let impliedRatePercent: string | null = null;
  if (!hasRate && loan.interestMethod !== 'flat' && hasEmi && loan.remainingInstalments && loan.remainingInstalments > 0) {
    const n = loan.remainingInstalments;
    if (baseEmi.mul(n).gt(balance.mul('1.01'))) {
      let lo = new Decimal(0);
      let hi = new Decimal('0.08'); // up to 96% p.a.
      for (let iter = 0; iter < 40; iter++) {
        const mid = lo.plus(hi).div(2);
        const f = mid.plus(1).pow(n);
        const testEmi = balance.mul(mid).mul(f).div(f.minus(1));
        if (testEmi.lt(baseEmi)) lo = mid;
        else hi = mid;
      }
      monthlyRate = lo.plus(hi).div(2);
      annualRate = monthlyRate.mul(1200);
      impliedRatePercent = annualRate.toFixed(2);
      assumptions.push(`Interest rate not entered — implied ≈ ${impliedRatePercent}% p.a. reducing from ₹${D(balance).toFixed(0)} over ${n} EMIs of ₹${D(baseEmi).toFixed(0)}.`);
    }
  }

  if (!hasRate && !impliedRatePercent) {
    assumptions.push('Interest rate not entered — remaining payoff assumes 0% interest (principal only).');
  } else if (loan.interestMethod === 'flat') {
    assumptions.push('Flat interest method entered — schedule treats remaining balance with zero monthly compounding.');
  } else if (hasRate) {
    assumptions.push(`Assumes constant ${D(loan.interestRate).toFixed(2)}% p.a. reducing balance interest.`);
  }

  if (!hasEmi && baseEmi.gt(0)) {
    assumptions.push('EMI derived from current balance, rate, and remaining instalments.');
  }

  if (baseEmi.lte(0)) {
    return {
      loanId: loan.id,
      currentBalance: toMoneyString(balance),
      emi: null,
      remainingMonths: loan.remainingInstalments ?? null,
      estimatedInterestRemaining: null,
      totalRemainingRepayment: null,
      expectedClosureDate: loan.expectedClosureDate ?? null,
      isEstimate: true,
      assumptions: [...assumptions, 'EMI not entered — cannot project closure date or schedule.'],
      schedule: [],
    };
  }

  const oneTimeExtra = D(extraParams?.oneTimeExtra);
  const oneTimeDate = extraParams?.oneTimeDate || today;
  const monthlyExtra = D(extraParams?.monthlyExtra);
  const mode = extraParams?.mode || 'reduce_tenure';
  let oneTimeApplied = false;

  let effectiveEmi = baseEmi;
  if (oneTimeExtra.gt(0) && mode === 'reduce_emi' && loan.remainingInstalments && oneTimeDate <= today) {
    balance = Decimal.max(0, balance.minus(oneTimeExtra));
    effectiveEmi = D(calculateEMI(balance, annualRate, loan.remainingInstalments));
    oneTimeApplied = true;
    assumptions.push('One-time extra reduces monthly EMI while keeping tenure fixed.');
  }

  // Build upcoming schedule starting from next due date (or loan.startDate if in the future)
  const currentYm = monthKey(today);
  const dueDay = loan.emiDueDay ?? 5;
  const thisMonthDue = dueDateForMonth(currentYm, dueDay);
  const paidThisMonth = loanPayments
    .filter((p) => monthKey(p.paymentDate) === currentYm && p.kind !== 'extra_principal')
    .reduce((acc, p) => acc.plus(D(p.amount)), new Decimal(0));

  let startDate =
    paidThisMonth.gte(baseEmi.mul(0.95))
      ? addMonths(thisMonthDue, 1, dueDay)
      : thisMonthDue;

  if (loan.startDate && loan.startDate > startDate) {
    startDate = loan.startDate;
  }

  const schedule: LoanScheduleRow[] = [];
  let totalInterest = new Decimal(0);
  let totalPaidOut = new Decimal(0);
  const paidInstallmentsCount = Math.max(
    0,
    (loan.totalTenureMonths ?? 0) - (loan.remainingInstalments ?? 0)
  );
  const MAX_MONTHS = 480; // 40 years safety cap

  // Guard against negative amortisation (EMI <= monthly interest)
  if (monthlyRate.gt(0) && effectiveEmi.plus(monthlyExtra).lte(balance.mul(monthlyRate))) {
    assumptions.push('EMI is less than or equal to monthly interest — loan will not close without a higher payment.');
    return {
      loanId: loan.id,
      currentBalance: toMoneyString(balance),
      emi: toMoneyString(effectiveEmi),
      remainingMonths: null,
      estimatedInterestRemaining: null,
      totalRemainingRepayment: null,
      expectedClosureDate: null,
      isEstimate: true,
      assumptions,
      schedule: [],
    };
  }

  for (let i = 0; i < MAX_MONTHS && balance.gt('0.01'); i++) {
    const dueDate = addMonths(startDate, i, dueDay);

    if (!oneTimeApplied && oneTimeExtra.gt(0) && oneTimeDate <= dueDate) {
      balance = Decimal.max(0, balance.minus(oneTimeExtra));
      oneTimeApplied = true;
      totalPaidOut = totalPaidOut.plus(oneTimeExtra);
      if (mode === 'reduce_emi' && loan.remainingInstalments) {
        const left = Math.max(1, loan.remainingInstalments - i);
        effectiveEmi = D(calculateEMI(balance, annualRate, left));
      }
      if (balance.lte('0.01')) break;
    }

    const opening = balance;
    const interest = opening.mul(monthlyRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const plannedTotal = effectiveEmi.plus(monthlyExtra);
    let principal = plannedTotal.minus(interest);
    let emiForMonth = plannedTotal;

    if (principal.gte(opening)) {
      principal = opening;
      emiForMonth = opening.plus(interest);
      balance = new Decimal(0);
    } else {
      balance = opening.minus(principal);
    }

    totalInterest = totalInterest.plus(interest);
    totalPaidOut = totalPaidOut.plus(emiForMonth);

    const paidThisRow = i === 0 && monthKey(dueDate) === currentYm ? paidThisMonth : new Decimal(0);
    const days = diffDays(today, dueDate);
    let status: LoanScheduleRow['status'] = 'upcoming';
    if (paidThisRow.gte(emiForMonth)) status = 'paid';
    else if (paidThisRow.gt(0)) status = 'partial';
    else if (days < 0) status = 'overdue';
    else if (days <= 7) status = 'soon';

    schedule.push({
      number: paidInstallmentsCount + i + 1,
      dueDate,
      emi: toMoneyString(emiForMonth),
      principal: toMoneyString(principal),
      interest: toMoneyString(interest),
      openingBalance: toMoneyString(opening),
      closingBalance: toMoneyString(balance),
      status,
      paidAmount: toMoneyString(paidThisRow),
      isEstimate: true,
    });
  }

  return {
    loanId: loan.id,
    currentBalance: toMoneyString(loan.currentOutstanding!),
    emi: toMoneyString(effectiveEmi),
    remainingMonths: schedule.length,
    estimatedInterestRemaining: (hasRate || impliedRatePercent) && loan.interestMethod !== 'flat' ? toMoneyString(totalInterest) : null,
    totalRemainingRepayment: toMoneyString(totalPaidOut),
    expectedClosureDate: schedule.length > 0 ? schedule[schedule.length - 1].dueDate : today,
    isEstimate: true,
    assumptions,
    schedule,
  };
}

export interface CreditCardMetrics {
  totalOutstanding: string;
  statementBalance: string | null;
  minimumDue: string | null;
  paidAgainstStatement: string;
  statementRemaining: string | null;
  minimumDueRemaining: string | null;
  activeStatement?: CreditCardStatement;
  isMinimumSatisfied: boolean;
  isStatementCleared: boolean;
}

/**
 * Keeps the 4 credit-card figures strictly separate — never fabricates statement
 * or minimum due from total outstanding balance.
 */
export function getCreditCardMetrics(
  card: CreditCard,
  statements: CreditCardStatement[],
  payments: Payment[]
): CreditCardMetrics {
  const cardStatements = statements
    .filter((s) => s.cardId === card.id)
    .sort((a, b) => b.statementDate.localeCompare(a.statementDate));

  const latestStmt = cardStatements[0];
  const stmtBalance = latestStmt?.statementBalance ?? card.statementBalance ?? null;
  const minDue = latestStmt?.minimumDue ?? card.minimumDue ?? null;

  const relevantPayments = payments.filter((p) => {
    if (p.isVoided || p.liabilityKind !== 'credit_card' || p.liabilityId !== card.id || p.status === 'failed') {
      return false;
    }
    if (latestStmt) {
      return p.statementId === latestStmt.id || (!p.statementId && p.paymentDate >= latestStmt.statementDate);
    }
    return false;
  });

  const paidAgainstStmt = toMoneyString(
    relevantPayments.reduce((acc, p) => acc.plus(D(p.amount)), new Decimal(0))
  );

  const stmtRemaining = stmtBalance !== null ? clampMinZero(subMoney(stmtBalance, paidAgainstStmt)) : null;
  const minRemaining = minDue !== null ? clampMinZero(subMoney(minDue, paidAgainstStmt)) : null;

  return {
    totalOutstanding: toMoneyString(card.totalOutstanding),
    statementBalance: stmtBalance !== null ? toMoneyString(stmtBalance) : null,
    minimumDue: minDue !== null ? toMoneyString(minDue) : null,
    paidAgainstStatement: paidAgainstStmt,
    statementRemaining: stmtRemaining,
    minimumDueRemaining: minRemaining,
    activeStatement: latestStmt,
    isMinimumSatisfied: minRemaining !== null ? D(minRemaining).lte(0) : false,
    isStatementCleared: stmtRemaining !== null ? D(stmtRemaining).lte(0) : false,
  };
}

/**
 * Builds consolidated due items for a specific date range [fromISO, toISO].
 */
export function buildDueItems(
  data: AppData,
  fromISO: string,
  toISO: string,
  today: string
): DueItem[] {
  const items: DueItem[] = [];
  const startYm = monthKey(fromISO);
  const endYm = monthKey(toISO);

  // Iterate months covering [fromISO, toISO]
  const months: string[] = [];
  let cursor = startYm;
  for (let guard = 0; guard < 36 && cursor <= endYm; guard++) {
    months.push(cursor);
    cursor = shiftMonthKey(cursor, 1);
  }

  // 1. Active Loans
  for (const loan of data.loans) {
    if (loan.status === 'closed') continue;
    const emi = loan.emiAmount;
    if (!emi || D(emi).lte(0)) continue;
    const dueDay = loan.emiDueDay ?? 5;
    const proj = projectLoan(loan, data.payments, today);
    const closureDate = proj.expectedClosureDate ?? loan.expectedClosureDate;

    for (const ym of months) {
      const dueDate = dueDateForMonth(ym, dueDay);
      if (dueDate < fromISO || dueDate > toISO) continue;
      if (loan.startDate && dueDate < loan.startDate) continue;
      if (closureDate && dueDate > addDays(closureDate, 10) && proj.remainingMonths !== null) continue;

      const paid = data.payments
        .filter(
          (p) =>
            !p.isVoided &&
            p.status !== 'failed' &&
            p.liabilityKind === 'loan' &&
            p.liabilityId === loan.id &&
            p.kind !== 'extra_principal' &&
            monthKey(p.paymentDate) === ym
        )
        .reduce((acc, p) => acc.plus(D(p.amount)), new Decimal(0));

      const remaining = clampMinZero(D(emi).minus(paid));
      const days = diffDays(today, dueDate);
      let status: DueItem['status'] = 'upcoming';
      if (D(remaining).lte('0.01')) status = 'paid';
      else if (paid.gt(0)) status = 'partial';
      else if (days < 0) status = 'overdue';
      else if (days <= 7) status = 'soon';

      items.push({
        id: `loan:${loan.id}:${ym}`,
        sourceKey: `loan:${loan.id}:${ym}`,
        dueDate,
        name: loan.name,
        provider: loan.lender,
        liabilityKind: 'loan',
        liabilityId: loan.id,
        expectedAmount: toMoneyString(emi),
        paidAmount: toMoneyString(paid),
        remainingAmount: remaining,
        status,
        confirmed: loan.scheduleConfirmed,
        isEstimate: !loan.scheduleConfirmed,
        paymentKind: 'emi',
        daysFromToday: days,
      });
    }
  }

  // 2. Credit Cards
  for (const card of data.creditCards) {
    const metrics = getCreditCardMetrics(card, data.statements, data.payments);
    const activeStmt = metrics.activeStatement;
    const dueDate = activeStmt?.dueDate ?? card.nextDueDate;
    if (!dueDate) continue;

    // For active statement inside window
    if (dueDate >= fromISO && dueDate <= toISO) {
      const expected = metrics.statementBalance ?? metrics.minimumDue;
      if (expected && D(expected).gt(0)) {
        const paid = metrics.paidAgainstStatement;
        const remaining = clampMinZero(subMoney(expected, paid));
        const days = diffDays(today, dueDate);
        let status: DueItem['status'] = 'upcoming';
        if (D(remaining).lte('0.01')) status = 'paid';
        else if (D(paid).gt(0)) status = 'partial';
        else if (days < 0) status = 'overdue';
        else if (days <= 7) status = 'soon';

        items.push({
          id: `cc:${card.id}:${activeStmt?.id ?? monthKey(dueDate)}`,
          sourceKey: `cc:${card.id}:${dueDate}`,
          dueDate,
          name: `${card.name} bill`,
          provider: card.bankName,
          liabilityKind: 'credit_card',
          liabilityId: card.id,
          statementId: activeStmt?.id,
          expectedAmount: toMoneyString(expected),
          paidAmount: paid,
          remainingAmount: remaining,
          minimumDueRemaining: metrics.minimumDueRemaining ?? undefined,
          status,
          confirmed: card.scheduleConfirmed || Boolean(activeStmt),
          isEstimate: !activeStmt,
          paymentKind: 'statement',
          daysFromToday: days,
        });
      }
    }
  }

  // 3. Pay Later Accounts
  for (const pl of data.payLater) {
    if (pl.instalments.length > 0) {
      for (const inst of pl.instalments) {
        if (inst.dueDate < fromISO || inst.dueDate > toISO) continue;
        const paid = data.payments
          .filter(
            (p) =>
              !p.isVoided &&
              p.status !== 'failed' &&
              p.liabilityKind === 'pay_later' &&
              p.liabilityId === pl.id &&
              (p.instalmentId === inst.id || (!p.instalmentId && monthKey(p.paymentDate) === monthKey(inst.dueDate)))
          )
          .reduce((acc, p) => acc.plus(D(p.amount)), new Decimal(inst.status === 'paid' ? inst.amount : 0));

        const paidCapped = D(inst.paidAmount).gt(paid) ? D(inst.paidAmount) : paid;
        const remaining = clampMinZero(D(inst.amount).minus(paidCapped));
        const days = diffDays(today, inst.dueDate);
        let status: DueItem['status'] = 'upcoming';
        if (D(remaining).lte('0.01') || inst.status === 'paid') status = 'paid';
        else if (paidCapped.gt(0)) status = 'partial';
        else if (days < 0) status = 'overdue';
        else if (days <= 7) status = 'soon';

        items.push({
          id: `pl:${pl.id}:${inst.id}`,
          sourceKey: `pl:${pl.id}:${inst.id}`,
          dueDate: inst.dueDate,
          name: inst.label ? `${pl.provider} · ${inst.label}` : `${pl.provider} #${inst.number}`,
          provider: pl.provider,
          liabilityKind: 'pay_later',
          liabilityId: pl.id,
          instalmentId: inst.id,
          expectedAmount: toMoneyString(inst.amount),
          paidAmount: toMoneyString(paidCapped),
          remainingAmount: status === 'paid' ? '0.00' : remaining,
          status,
          confirmed: pl.scheduleConfirmed,
          isEstimate: false,
          paymentKind: 'instalment',
          daysFromToday: days,
        });
      }
    } else if (pl.monthlyDue && pl.nextDueDate && pl.nextDueDate >= fromISO && pl.nextDueDate <= toISO) {
      const days = diffDays(today, pl.nextDueDate);
      items.push({
        id: `pl:${pl.id}:${monthKey(pl.nextDueDate)}`,
        sourceKey: `pl:${pl.id}:${monthKey(pl.nextDueDate)}`,
        dueDate: pl.nextDueDate,
        name: `${pl.provider} due`,
        provider: pl.provider,
        liabilityKind: 'pay_later',
        liabilityId: pl.id,
        expectedAmount: toMoneyString(pl.monthlyDue),
        paidAmount: '0.00',
        remainingAmount: toMoneyString(pl.monthlyDue),
        status: days < 0 ? 'overdue' : days <= 7 ? 'soon' : 'upcoming',
        confirmed: pl.scheduleConfirmed,
        isEstimate: false,
        paymentKind: 'instalment',
        daysFromToday: days,
      });
    }
  }

  // 4. Recurring Expenses
  for (const rec of data.recurring) {
    if (!rec.active || rec.kind !== 'expense') continue;
    for (const ym of months) {
      const dueDate = dueDateForMonth(ym, rec.dayOfMonth);
      if (dueDate < fromISO || dueDate > toISO) continue;
      if (rec.nextDueDate && dueDate < rec.nextDueDate && !data.payments.some((p) => !p.isVoided && p.liabilityKind === 'recurring' && p.liabilityId === rec.id && monthKey(p.paymentDate) === ym)) continue;
      if (!rec.confirmed && dueDate < today) continue;
      const paid = data.payments
        .filter(
          (p) =>
            !p.isVoided &&
            p.status !== 'failed' &&
            p.liabilityKind === 'recurring' &&
            p.liabilityId === rec.id &&
            monthKey(p.paymentDate) === ym
        )
        .reduce((acc, p) => acc.plus(D(p.amount)), new Decimal(0));
      const remaining = clampMinZero(D(rec.amount).minus(paid));
      const days = diffDays(today, dueDate);
      let status: DueItem['status'] = 'upcoming';
      if (D(remaining).lte('0.01')) status = 'paid';
      else if (paid.gt(0)) status = 'partial';
      else if (days < 0) status = 'overdue';
      else if (days <= 7) status = 'soon';

      items.push({
        id: `rec:${rec.id}:${ym}`,
        sourceKey: `rec:${rec.id}:${ym}`,
        dueDate,
        name: rec.name,
        provider: rec.category,
        liabilityKind: 'recurring',
        liabilityId: rec.id,
        expectedAmount: toMoneyString(rec.amount),
        paidAmount: toMoneyString(paid),
        remainingAmount: remaining,
        status,
        confirmed: rec.confirmed,
        isEstimate: !rec.confirmed,
        paymentKind: 'bill',
        daysFromToday: days,
      });
    }
  }

  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
}

/**
 * Generates expected recurring income events inside [fromISO, toISO].
 */
export function buildExpectedIncomeEvents(
  recurring: RecurringObligation[],
  fromISO: string,
  toISO: string,
  enabledIds?: Set<string>
): { id: string; date: string; name: string; amount: string; confirmed: boolean }[] {
  const startYm = monthKey(fromISO);
  const endYm = monthKey(toISO);
  const months: string[] = [];
  let cursor = startYm;
  for (let guard = 0; guard < 36 && cursor <= endYm; guard++) {
    months.push(cursor);
    cursor = shiftMonthKey(cursor, 1);
  }

  const events: { id: string; date: string; name: string; amount: string; confirmed: boolean }[] = [];
  for (const rec of recurring) {
    if (!rec.active || rec.kind !== 'income') continue;
    if (enabledIds && !enabledIds.has(rec.id)) continue;
    for (const ym of months) {
      const date =
        rec.category === 'Salary'
          ? paydayForMonth(ym, rec.dayOfMonth)
          : dueDateForMonth(ym, rec.dayOfMonth);
      if (date < fromISO || date > toISO) continue;
      if (rec.nextDueDate && date < rec.nextDueDate) continue;
      events.push({
        id: `inc:${rec.id}:${ym}`,
        date,
        name: rec.name,
        amount: toMoneyString(rec.amount),
        confirmed: rec.confirmed,
      });
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export function getTotalBankBalance(accounts: Account[]): string {
  return addMoney(...accounts.filter((a) => !a.isArchived).map((a) => a.balance));
}

/**
 * Spendable liquid cash only — excludes locked/reserve deposit accounts (e.g. FD, EPFO)
 * so Waterline Runway and Next 15 Days never suggest spending emergency savings.
 */
export function getLiquidCashBalance(accounts: Account[]): string {
  return addMoney(...accounts.filter((a) => !a.isArchived && a.type !== 'deposit').map((a) => a.balance));
}

/**
 * Calculates the Waterline Runway: cash stepping down at each due payment
 * and rising at each expected income.
 */
export function calculateRunway(
  data: AppData,
  today: string,
  horizonDays = 30,
  options?: {
    enabledRecurringIds?: Set<string>;
    useNextPayDate?: boolean;
  }
): RunwaySummary {
  const currentCash = getLiquidCashBalance(data.accounts);
  const futureEnd = addDays(today, horizonDays);

  // Determine headline window: through next confirmed pay date if requested & within 45d, else horizonDays
  let horizonEndDate = futureEnd;
  let horizonReason = `Next ${horizonDays} days`;

  if (options?.useNextPayDate) {
    const incomes = buildExpectedIncomeEvents(
      data.recurring,
      addDays(today, 1),
      addDays(today, 45),
      options?.enabledRecurringIds
    ).filter((i) => i.confirmed);
    if (incomes.length > 0 && incomes[0].date <= futureEnd) {
      horizonEndDate = incomes[0].date;
      horizonReason = `Through next pay date (${incomes[0].name})`;
    } else if (incomes.length > 0) {
      horizonEndDate = addDays(incomes[0].date, -1);
      horizonReason = `Until next pay date (${incomes[0].name})`;
    }
  }

  // Include overdue items from up to 31 days ago through horizonEndDate
  const windowFrom = addDays(today, -31);
  const fullWindowEnd = horizonEndDate > futureEnd ? horizonEndDate : futureEnd;
  const allDues = buildDueItems(data, windowFrom, fullWindowEnd, today).filter(
    (d) => d.status !== 'paid' || d.dueDate >= today
  );

  // Filter strictly for Waterline timeline: overdue grouped onto today + future up to fullWindowEnd
  const incomes = buildExpectedIncomeEvents(
    data.recurring,
    today,
    fullWindowEnd,
    options?.enabledRecurringIds
  );

  // Headline uses unpaid dues up to horizonEndDate
  const headlineDues = allDues.filter((d) => d.dueDate <= horizonEndDate && d.status !== 'paid');
  const totalDueInHorizon = addMoney(...allDues.filter((d) => d.dueDate <= horizonEndDate).map((d) => d.expectedAmount));
  const unpaidDueInHorizon = addMoney(...headlineDues.map((d) => d.remainingAmount));

  // Build daily points from today to fullWindowEnd
  const points: WaterlinePoint[] = [];
  let running = D(currentCash);
  let firstShortfallDate: string | undefined;
  let firstShortfallAmount: string | undefined;

  const overdueToday = allDues.filter((d) => d.dueDate < today && d.status !== 'paid');

  for (let i = 0; i <= diffDays(today, fullWindowEnd); i++) {
    const date = addDays(today, i);
    const opening = running;
    const dayDues = i === 0
      ? [...overdueToday, ...allDues.filter((d) => d.dueDate === date)]
      : allDues.filter((d) => d.dueDate === date);
    const dayIncomes = incomes.filter((inc) => inc.date === date);

    const inflow = dayIncomes.reduce((acc, inc) => acc.plus(D(inc.amount)), new Decimal(0));
    const outflow = dayDues
      .filter((d) => d.status !== 'paid')
      .reduce((acc, d) => acc.plus(D(d.remainingAmount)), new Decimal(0));

    // Apply income before outflows on same day so salary-day EMIs are accurate
    running = opening.plus(inflow).minus(outflow);

    const isShortfall = running.isNegative();
    const shortfallAmt = isShortfall ? toMoneyString(running.abs()) : '0.00';
    if (isShortfall && !firstShortfallDate) {
      firstShortfallDate = date;
      firstShortfallAmount = shortfallAmt;
    }

    points.push({
      date,
      openingBalance: toMoneyString(opening),
      balance: toMoneyString(running),
      outflow: toMoneyString(outflow),
      inflow: toMoneyString(inflow),
      dues: dayDues,
      incomes: dayIncomes,
      isForecast: i > 0,
      isShortfall,
      shortfallAmount: shortfallAmt,
    });
  }

  const incomeInHeadline = addMoney(
    ...incomes.filter((inc) => inc.date >= today && inc.date < horizonEndDate).map((inc) => inc.amount)
  );
  const leftAfterDues = subMoney(addMoney(currentCash, incomeInHeadline), unpaidDueInHorizon);
  const isCovered = D(leftAfterDues).gte(0);
  const toArrange = isCovered ? '0.00' : toMoneyString(D(leftAfterDues).abs());

  const excludesUnknownCount = data.loans.filter(
    (l) => l.status === 'active' && (!l.emiAmount || D(l.emiAmount).lte(0))
  ).length;

  return {
    horizonEndDate,
    horizonReason,
    currentCash,
    totalDue: totalDueInHorizon,
    unpaidDue: unpaidDueInHorizon,
    expectedIncomeInWindow: incomeInHeadline,
    leftAfterDues,
    toArrange,
    isCovered,
    firstShortfallDate,
    firstShortfallAmount,
    points,
    excludesUnknownCount,
  };
}

export interface DebtSummary {
  activeLoansCount: number;
  closedLoansCount: number;
  totalLoanOutstanding: string;
  totalCardOutstanding: string;
  totalPayLaterOutstanding: string;
  totalOutstanding: string;
  monthlyEmiTotal: string;
  nextMonthDueTotal: string;
  totalPaidAllTime: string;
  totalInterestPaidKnown: string | null;
  debtFreeDate: string | null;
  excludesBalanceCount: number;
  excludesEmiCount: number;
  lenderBreakdown: { lender: string; amount: string; sharePercent: number }[];
}

export function calculateDebtSummary(data: AppData, today: string): DebtSummary {
  const activeLoans = data.loans.filter((l) => l.status === 'active');
  const closedLoans = data.loans.filter((l) => l.status === 'closed');

  const excludesBalanceCount = activeLoans.filter(
    (l) => !l.currentOutstanding && l.currentOutstanding !== '0'
  ).length;
  const excludesEmiCount = activeLoans.filter((l) => !l.emiAmount || D(l.emiAmount).lte(0)).length;

  const totalLoanOutstanding = addMoney(...activeLoans.map((l) => l.currentOutstanding));
  const totalCardOutstanding = addMoney(...data.creditCards.map((c) => c.totalOutstanding));
  const totalPayLaterOutstanding = addMoney(...data.payLater.map((p) => p.totalOutstanding));
  const totalOutstanding = addMoney(
    totalLoanOutstanding,
    totalCardOutstanding,
    totalPayLaterOutstanding
  );

  const monthlyEmiTotal = addMoney(...activeLoans.map((l) => l.emiAmount));

  const nextYm = shiftMonthKey(monthKey(today), 1);
  const nextMonthDues = buildDueItems(
    data,
    `${nextYm}-01`,
    dueDateForMonth(nextYm, 31),
    today
  );
  const nextMonthDueTotal = addMoney(...nextMonthDues.map((d) => d.expectedAmount));

  const validPayments = data.payments.filter((p) => !p.isVoided && p.status !== 'failed');
  const totalPaidAllTime = addMoney(...validPayments.map((p) => p.amount));

  // Debt-free date is the latest projected closure among active loans
  let debtFreeDate: string | null = null;
  for (const loan of activeLoans) {
    const proj = projectLoan(loan, data.payments, today);
    if (proj.expectedClosureDate && (!debtFreeDate || proj.expectedClosureDate > debtFreeDate)) {
      debtFreeDate = proj.expectedClosureDate;
    }
  }

  // Lender breakdown
  const lenderMap = new Map<string, Decimal>();
  for (const l of activeLoans) {
    if (!l.currentOutstanding) continue;
    const prev = lenderMap.get(l.lender) ?? new Decimal(0);
    lenderMap.set(l.lender, prev.plus(D(l.currentOutstanding)));
  }
  for (const c of data.creditCards) {
    if (D(c.totalOutstanding).lte(0)) continue;
    const prev = lenderMap.get(c.bankName) ?? new Decimal(0);
    lenderMap.set(c.bankName, prev.plus(D(c.totalOutstanding)));
  }
  for (const pl of data.payLater) {
    if (D(pl.totalOutstanding).lte(0)) continue;
    const prev = lenderMap.get(pl.provider) ?? new Decimal(0);
    lenderMap.set(pl.provider, prev.plus(D(pl.totalOutstanding)));
  }

  const grand = D(totalOutstanding);
  const lenderBreakdown = Array.from(lenderMap.entries())
    .map(([lender, amt]) => ({
      lender,
      amount: toMoneyString(amt),
      sharePercent: grand.gt(0) ? Number(amt.div(grand).mul(100).toFixed(1)) : 0,
    }))
    .sort((a, b) => D(b.amount).cmp(D(a.amount)));

  // Estimate known interest paid so far only for loans with originalPrincipal + currentOutstanding
  let interestKnownSum = new Decimal(0);
  let hasAnyInterestKnown = false;
  for (const l of activeLoans) {
    if (l.originalPrincipal && l.currentOutstanding) {
      const paidForLoan = validPayments
        .filter((p) => p.liabilityKind === 'loan' && p.liabilityId === l.id)
        .reduce((acc, p) => acc.plus(D(p.amount)), new Decimal(0));
      const principalReduced = D(l.originalPrincipal).minus(D(l.currentOutstanding));
      if (paidForLoan.gt(principalReduced) && principalReduced.gte(0)) {
        interestKnownSum = interestKnownSum.plus(paidForLoan.minus(principalReduced));
        hasAnyInterestKnown = true;
      }
    }
  }

  return {
    activeLoansCount: activeLoans.length,
    closedLoansCount: closedLoans.length,
    totalLoanOutstanding,
    totalCardOutstanding,
    totalPayLaterOutstanding,
    totalOutstanding,
    monthlyEmiTotal,
    nextMonthDueTotal,
    totalPaidAllTime,
    totalInterestPaidKnown: hasAnyInterestKnown ? toMoneyString(interestKnownSum) : null,
    debtFreeDate,
    excludesBalanceCount,
    excludesEmiCount,
    lenderBreakdown,
  };
}

export interface MeltSeriesMonth {
  ym: string;
  total: string;
  byLoan: Record<string, string>;
}

/**
 * Generates stacked "Melt" curves showing each loan draining down to zero.
 */
export function buildMeltSeries(
  loans: Loan[],
  payments: Payment[],
  today: string,
  extraScenario?: Partial<Scenario>,
  maxMonths = 48
): { months: MeltSeriesMonth[]; totalInterest: string; closureDate: string | null } {
  const activeLoans = loans.filter((l) => l.status === 'active' && l.currentOutstanding && D(l.currentOutstanding).gt(0));
  const projections = activeLoans.map((loan) => {
    const applies = !extraScenario?.loanId || extraScenario.loanId === loan.id;
    return {
      loan,
      proj: projectLoan(
        loan,
        payments,
        today,
        applies && extraScenario
          ? {
              oneTimeExtra: extraScenario.oneTimeExtra,
              oneTimeDate: extraScenario.oneTimeDate,
              monthlyExtra: extraScenario.monthlyExtra,
              newEmi: extraScenario.newEmi,
              mode: extraScenario.mode,
            }
          : undefined
      ),
    };
  });

  // Determine how many months to plot
  const longest = projections.reduce((mx, p) => Math.max(mx, p.proj.schedule.length), 0);
  const horizon = Math.min(maxMonths, Math.max(12, longest));
  const startYm = monthKey(today);
  const months: MeltSeriesMonth[] = [];

  for (let i = 0; i <= horizon; i++) {
    const ym = shiftMonthKey(startYm, i);
    const byLoan: Record<string, string> = {};
    let total = new Decimal(0);

    for (const { loan, proj } of projections) {
      if (i === 0) {
        byLoan[loan.id] = toMoneyString(loan.currentOutstanding!);
        total = total.plus(D(loan.currentOutstanding));
      } else {
        const row = proj.schedule.find((r) => monthKey(r.dueDate) === ym);
        if (row) {
          byLoan[loan.id] = row.closingBalance;
          total = total.plus(D(row.closingBalance));
        } else {
          // If before schedule start use current; if after last row it is paid off (0)
          const first = proj.schedule[0];
          const val = first && ym < monthKey(first.dueDate) ? D(loan.currentOutstanding) : new Decimal(0);
          byLoan[loan.id] = toMoneyString(val);
          total = total.plus(val);
        }
      }
    }
    months.push({ ym, total: toMoneyString(total), byLoan });
  }

  let totalInterest = new Decimal(0);
  let closureDate: string | null = null;
  for (const { proj } of projections) {
    if (proj.estimatedInterestRemaining) totalInterest = totalInterest.plus(D(proj.estimatedInterestRemaining));
    if (proj.expectedClosureDate && (!closureDate || proj.expectedClosureDate > closureDate)) {
      closureDate = proj.expectedClosureDate;
    }
  }

  return { months, totalInterest: toMoneyString(totalInterest), closureDate };
}

export interface MonthlyCashFlowSummary {
  ym: string;
  income: string;
  expenses: string;
  debtPaid: string;
  netCashFlow: string;
  categoryBreakdown: { category: string; amount: string; percent: number }[];
}

/**
 * Computes monthly cash flow strictly avoiding double-counting:
 * - Internal transfers are NEVER income or expense.
 * - Credit card purchases (`cc_purchase`) count as expenses once.
 * - Credit card bill payments (`debt_settlement` or Payments table) are tracked separately as debtPaid.
 */
export function calculateMonthlyCashFlow(
  data: AppData,
  ym: string
): MonthlyCashFlowSummary {
  const txns = data.transactions.filter((t) => monthKey(t.date) === ym);
  const income = addMoney(...txns.filter((t) => t.type === 'income').map((t) => t.amount));

  const expenseTxns = txns.filter((t) => t.type === 'expense' || t.type === 'cc_purchase');
  const expenses = addMoney(...expenseTxns.map((t) => t.amount));

  const debtPaid = addMoney(
    ...data.payments
      .filter((p) => !p.isVoided && p.status !== 'failed' && monthKey(p.paymentDate) === ym && p.liabilityKind !== 'recurring')
      .map((p) => p.amount)
  );

  const catMap = new Map<string, Decimal>();
  for (const t of expenseTxns) {
    catMap.set(t.category, (catMap.get(t.category) ?? new Decimal(0)).plus(D(t.amount)));
  }
  const expDec = D(expenses);
  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, amt]) => ({
      category,
      amount: toMoneyString(amt),
      percent: expDec.gt(0) ? Number(amt.div(expDec).mul(100).toFixed(1)) : 0,
    }))
    .sort((a, b) => D(b.amount).cmp(D(a.amount)));

  return {
    ym,
    income,
    expenses,
    debtPaid,
    netCashFlow: subMoney(income, addMoney(expenses, debtPaid)),
    categoryBreakdown,
  };
}

export interface ForecastMonthRow {
  ym: string;
  openingBalance: string;
  income: string;
  dues: string;
  otherExpenses: string;
  closingBalance: string;
  isShortfall: boolean;
  shortfallAmount: string;
}

export function buildForecast(
  data: AppData,
  today: string,
  monthsAhead: 1 | 3 | 6 | 12,
  enabledRecurringIds?: Set<string>,
  extraMonthlyIncome = '0',
  oneTimeOutflow = '0'
): ForecastMonthRow[] {
  const rows: ForecastMonthRow[] = [];
  let running = D(getTotalBankBalance(data.accounts));
  const startYm = monthKey(today);

  for (let i = 0; i < monthsAhead; i++) {
    const ym = shiftMonthKey(startYm, i);
    const opening = running;
    const from = i === 0 ? today : `${ym}-01`;
    const to = dueDateForMonth(ym, 31);

    const incEvents = buildExpectedIncomeEvents(data.recurring, from, to, enabledRecurringIds);
    const income = addMoney(
      ...incEvents.map((e) => e.amount),
      extraMonthlyIncome
    );

    const dues = buildDueItems(data, from, to, today).filter((d) => d.status !== 'paid');
    const loanAndDebtDues = dues.filter((d) => d.liabilityKind !== 'recurring');
    const recurringExpDues = dues.filter((d) => d.liabilityKind === 'recurring');

    const duesTotal = addMoney(...loanAndDebtDues.map((d) => d.remainingAmount));
    const otherExpenses = addMoney(
      ...recurringExpDues.map((d) => d.remainingAmount),
      i === 0 ? oneTimeOutflow : '0'
    );

    running = opening.plus(D(income)).minus(D(duesTotal)).minus(D(otherExpenses));
    const isShortfall = running.isNegative();

    rows.push({
      ym,
      openingBalance: toMoneyString(opening),
      income,
      dues: duesTotal,
      otherExpenses,
      closingBalance: toMoneyString(running),
      isShortfall,
      shortfallAmount: isShortfall ? toMoneyString(running.abs()) : '0.00',
    });
  }
  return rows;
}

/**
 * Checks if a payment looks like a duplicate (same liability, same amount, within 2 days).
 */
export function findPossibleDuplicatePayment(
  payments: Payment[],
  candidate: { liabilityId: string; amount: string; paymentDate: string }
): Payment | undefined {
  const candAmt = D(candidate.amount);
  return payments.find(
    (p) =>
      !p.isVoided &&
      p.liabilityId === candidate.liabilityId &&
      D(p.amount).minus(candAmt).abs().lte('0.01') &&
      Math.abs(diffDays(p.paymentDate, candidate.paymentDate)) <= 2
  );
}

/**
 * Computes which top-level modules should be visible based on real user records.
 * Adaptive UI rule: never show empty sections or categories.
 */
export function getModuleVisibility(data: AppData) {
  const hasAccounts = data.accounts.length > 0;
  const hasLoans = data.loans.length > 0;
  const hasCards = data.creditCards.length > 0;
  const hasPayLater = data.payLater.length > 0;
  const hasDebts = hasLoans || hasCards || hasPayLater;
  const hasCashFlow = data.transactions.length > 0 || data.recurring.length > 0;
  const hasMoney = hasAccounts || hasCashFlow;
  const hasDue =
    data.loans.some((l) => l.status === 'active' && l.emiAmount && D(l.emiAmount).gt(0)) ||
    hasCards ||
    hasPayLater ||
    data.recurring.some((r) => r.active && r.kind === 'expense');
  const hasAnyData = hasAccounts || hasDebts || hasCashFlow || data.payments.length > 0;
  const hasAnalytics = hasAnyData;

  return {
    hasAnyData,
    hasAccounts,
    hasLoans,
    hasCards,
    hasPayLater,
    hasDebts,
    hasCashFlow,
    hasMoney,
    hasDue,
    hasAnalytics,
  };
}
