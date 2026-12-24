import React from 'react';
import type { CurrencyCode, DueItem, Loan, Payment } from '../../types/finance';
import { formatMonthYear, formatRelativeDay, formatShortDate, diffDays } from '../../lib/dates';
import { D, formatMoney } from '../../lib/finance/money';
import { projectLoan } from '../../lib/finance/engine';
import { StatusChip } from '../ui/Primitives';

/**
 * SIGNATURE LIST COMPONENT: Cash Trail Row
 * Compact tappable row showing date, name, amount, status, mini cash-level bar
 * showing cash left after this payment, and a quick 2-tap Record button!
 */
export const CashTrailRow: React.FC<{
  item: DueItem;
  cashAfter?: string;
  maxCashRef?: number;
  today: string;
  currency: CurrencyCode;
  locale: string;
  privacy: boolean;
  onRecord: (item: DueItem) => void;
  onOpenLiability: (item: DueItem) => void;
}> = ({ item, cashAfter, maxCashRef = 1, today, currency, locale, privacy, onRecord, onOpenLiability }) => {
  const afterNum = cashAfter !== undefined ? D(cashAfter).toNumber() : null;
  const barPercent = afterNum !== null && maxCashRef > 0
    ? Math.max(0, Math.min(100, (afterNum / maxCashRef) * 100))
    : 0;
  const isNeg = afterNum !== null && afterNum < 0;

  return (
    <div
      className="group flex items-center gap-3 py-3 border-b border-line last:border-b-0 hover:bg-elevated/60 -mx-2 px-2 rounded-ctrl transition cursor-pointer"
      onClick={() => onOpenLiability(item)}
    >
      {/* Date badge */}
      <div className="w-12 shrink-0 text-center">
        <div className="text-xs font-bold text-ink tabular-nums leading-tight">
          {formatShortDate(item.dueDate).split(' ')[0]}
        </div>
        <div className="text-[10px] uppercase tracking-wider text-muted leading-tight">
          {formatShortDate(item.dueDate).split(' ')[1]}
        </div>
      </div>

      {/* Name & trail bar */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm text-ink truncate">{item.name}</span>
          <StatusChip status={item.status} />
          {!item.confirmed && <StatusChip status="unconfirmed" label="Unconfirmed" />}
        </div>
        <div className="flex items-center gap-2 mt-1 text-xs text-muted flex-wrap">
          <span className="whitespace-nowrap">{formatRelativeDay(item.dueDate, today)}</span>
          {cashAfter !== undefined && item.status !== 'paid' && (
            <>
              <span>·</span>
              <span className={`inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap ${isNeg ? 'text-overdue font-semibold' : ''}`}>
                <span className="hidden sm:inline-block w-14 h-1.5 rounded-full bg-line overflow-hidden">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${isNeg ? 100 : barPercent}%`,
                      backgroundColor: isNeg ? 'var(--overdue)' : 'var(--water)',
                    }}
                  />
                </span>
                <span>
                  {isNeg ? 'Short ' : 'Left '}
                  {formatMoney(isNeg ? Math.abs(afterNum!) : cashAfter, { currency, locale, privacy, compact: true })}
                </span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Amount & compact Record trigger */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="text-right">
          <div className="text-sm font-semibold text-ink tabular-nums">
            {formatMoney(item.status === 'paid' ? item.paidAmount : item.remainingAmount, {
              currency,
              locale,
              privacy,
            })}
          </div>
          {item.status === 'partial' && (
            <div className="text-[10px] text-muted tabular-nums">
              of {formatMoney(item.expectedAmount, { currency, locale, privacy })}
            </div>
          )}
        </div>

        {item.status !== 'paid' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRecord(item);
            }}
            className="h-9 px-3 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition shrink-0"
          >
            Record
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Payoff Horizon: One horizontal bar per active loan ending at its projected closure date.
 */
export const PayoffHorizon: React.FC<{
  loans: Loan[];
  payments: Payment[];
  today: string;
  currency: CurrencyCode;
  locale: string;
  privacy: boolean;
  onSelectLoan: (loanId: string) => void;
}> = ({ loans, payments, today, currency, locale, privacy, onSelectLoan }) => {
  const rows = loans
    .filter((l) => l.status === 'active')
    .map((loan) => ({ loan, proj: projectLoan(loan, payments, today) }))
    .filter((r) => r.proj.expectedClosureDate);

  if (rows.length === 0) {
    return <p className="text-xs text-muted py-4">Add a loan balance & EMI to see payoff timelines.</p>;
  }

  const maxDays = Math.max(
    90,
    ...rows.map((r) => Math.max(1, diffDays(today, r.proj.expectedClosureDate!)))
  );

  return (
    <div className="space-y-3">
      {rows.map(({ loan, proj }) => {
        const d = Math.max(1, diffDays(today, proj.expectedClosureDate!));
        const pct = Math.max(8, Math.min(100, (d / maxDays) * 100));
        const repaidPct =
          loan.originalPrincipal && D(loan.originalPrincipal).gt(0) && loan.currentOutstanding
            ? Math.max(
                0,
                Math.min(
                  100,
                  D(loan.originalPrincipal).minus(D(loan.currentOutstanding)).div(D(loan.originalPrincipal)).mul(100).toNumber()
                )
              )
            : 0;

        return (
          <button
            key={loan.id}
            type="button"
            onClick={() => onSelectLoan(loan.id)}
            className="w-full text-left group"
          >
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-sm font-medium text-ink group-hover:text-water transition truncate">
                {loan.name}
                <span className="text-xs text-muted font-normal ml-1.5">{loan.lender}</span>
              </span>
              <span className="text-xs text-muted tabular-nums shrink-0">
                ≈ {formatMonthYear(proj.expectedClosureDate!)}
                {proj.remainingMonths !== null ? ` · ${proj.remainingMonths} mo` : ''}
              </span>
            </div>
            <div className="relative h-6 rounded-ctrl bg-elevated border border-line overflow-hidden">
              <div
                className="h-full rounded-r-ctrl flex items-center justify-end pr-2 text-[10px] font-semibold text-white tabular-nums transition-all"
                style={{
                  width: `${pct}%`,
                  background: 'var(--water)',
                  opacity: 0.9,
                }}
              >
                {pct > 24 && formatMoney(loan.currentOutstanding, { currency, locale, privacy, compact: true })}
              </div>
              {repaidPct > 0 && (
                <div
                  className="absolute bottom-0 left-0 h-1 bg-paid"
                  style={{ width: `${Math.min(100, (pct * repaidPct) / 100)}%` }}
                  title={`${Math.round(repaidPct)}% repaid`}
                />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
