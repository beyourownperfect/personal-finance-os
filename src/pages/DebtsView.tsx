import React, { useMemo, useState } from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  buildMeltSeries,
  calculateDebtSummary,
  getCreditCardMetrics,
  getModuleVisibility,
  projectLoan,
} from '../lib/finance/engine';
import { formatMonthYear, formatShortDate } from '../lib/dates';
import { D, formatMoney } from '../lib/finance/money';
import { MeltChart } from '../components/charts/MeltChart';
import { MoneyText } from '../components/ui/MoneyText';
import { StatusChip } from '../components/ui/Primitives';

type SortKey = 'due' | 'balance' | 'rate' | 'closure';

export const DebtsView: React.FC = () => {
  const { data, today, openRecordPayment, setOverlay } = useFinance();
  const [sortBy, setSortBy] = useState<SortKey>('due');
  const [extraMonthly, setExtraMonthly] = useState(0);

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;
  const vis = useMemo(() => getModuleVisibility(data), [data]);
  const summary = useMemo(() => calculateDebtSummary(data, today), [data, today]);

  const baseMelt = useMemo(
    () => buildMeltSeries(data.loans, data.payments, today, undefined, 48),
    [data.loans, data.payments, today]
  );

  const sliderMelt = useMemo(() => {
    if (extraMonthly <= 0) return null;
    return buildMeltSeries(
      data.loans,
      data.payments,
      today,
      { monthlyExtra: String(extraMonthly), mode: 'reduce_tenure' },
      48
    );
  }, [data.loans, data.payments, today, extraMonthly]);

  const activeLoans = useMemo(() => {
    const list = data.loans
      .filter((l) => l.status === 'active')
      .map((loan) => ({ loan, proj: projectLoan(loan, data.payments, today) }));

    return list.sort((a, b) => {
      if (sortBy === 'balance') return D(b.loan.currentOutstanding).cmp(D(a.loan.currentOutstanding));
      if (sortBy === 'rate') return D(b.loan.interestRate).cmp(D(a.loan.interestRate));
      if (sortBy === 'closure') {
        return (a.proj.expectedClosureDate || '9999').localeCompare(b.proj.expectedClosureDate || '9999');
      }
      return (a.loan.emiDueDay || 99) - (b.loan.emiDueDay || 99);
    });
  }, [data.loans, data.payments, today, sortBy]);

  return (
    <div className="space-y-8 pb-8">
      {/* Consolidated Header */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-5 py-4 border-y border-line">
        <div>
          <span className="block text-xs text-muted">Total outstanding</span>
          <span className="font-display text-2xl font-bold text-ink tabular-nums">
            <MoneyText value={summary.totalOutstanding} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Monthly EMIs</span>
          <span className="font-display text-2xl font-bold text-ink tabular-nums">
            <MoneyText value={summary.monthlyEmiTotal} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Next month dues</span>
          <span className="font-display text-2xl font-bold text-water tabular-nums">
            <MoneyText value={summary.nextMonthDueTotal} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Total paid</span>
          <span className="font-display text-2xl font-bold text-paid tabular-nums">
            <MoneyText value={summary.totalPaidAllTime} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Est. interest paid</span>
          <span className="font-display text-2xl font-bold text-ink tabular-nums">
            <MoneyText value={summary.totalInterestPaidKnown} kind="estimate" currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Debt-free date</span>
          <span className="font-display text-2xl font-bold text-ink">
            {summary.debtFreeDate ? `≈ ${formatMonthYear(summary.debtFreeDate)}` : '—'}
          </span>
        </div>
      </div>

      {summary.excludesBalanceCount > 0 && (
        <p className="text-xs text-sun-ink -mt-5">
          Excludes {summary.excludesBalanceCount} active loan{summary.excludesBalanceCount > 1 ? 's' : ''} with no balance entered.
        </p>
      )}

      {/* Signature MELT interactive section + Lender split */}
      {vis.hasLoans && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-ink">The Melt — drag to test extra payoff</h3>
              <button
                type="button"
                onClick={() => setOverlay({ type: 'what_if' })}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-scenario hover:opacity-80"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Full What-if Lab
              </button>
            </div>
            <MeltChart
              baseMonths={baseMelt.months}
              scenarioMonths={sliderMelt?.months}
              loans={data.loans}
              currency={currency}
              locale={locale}
              privacy={privacy}
            />
            <div className="p-3.5 rounded-panel bg-surface border border-line flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-ink">Extra monthly payment (what-if)</span>
                  <span className="font-bold text-scenario tabular-nums">
                    +{formatMoney(extraMonthly, { currency, locale, privacy })}/mo
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30000}
                  step={1000}
                  value={extraMonthly}
                  onChange={(e) => setExtraMonthly(Number(e.target.value))}
                  className="w-full accent-[#733EC7]"
                />
              </div>
              {sliderMelt && (
                <div className="text-xs sm:text-right shrink-0 sm:pl-4 sm:border-l sm:border-line">
                  <span className="block text-scenario font-semibold">
                    Debt-free ≈ {sliderMelt.closureDate ? formatMonthYear(sliderMelt.closureDate) : '—'}
                  </span>
                  <span className="text-muted tabular-nums">
                    Est. interest saved ≈{' '}
                    {formatMoney(
                      Math.max(0, D(baseMelt.totalInterest).minus(D(sliderMelt.totalInterest)).toNumber()),
                      { currency, locale, privacy }
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <h3 className="font-display text-lg font-bold text-ink">Lender split</h3>
            <div className="space-y-3 pt-1">
              {summary.lenderBreakdown.map((row) => (
                <div key={row.lender}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-ink">{row.lender}</span>
                    <span className="text-muted tabular-nums">
                      {formatMoney(row.amount, { currency, locale, privacy })} · {row.sharePercent}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-elevated border border-line overflow-hidden">
                    <div className="h-full bg-water rounded-full" style={{ width: `${row.sharePercent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* LOANS SECTION (shown only if loans exist) */}
      {vis.hasLoans && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-lg font-bold text-ink">
              Loans ({activeLoans.length})
              {summary.closedLoansCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOverlay({ type: 'history' })}
                  className="ml-2 text-xs font-medium text-muted hover:text-water underline underline-offset-2"
                >
                  {summary.closedLoansCount} closed
                </button>
              )}
            </h3>
            <div className="flex items-center gap-1 text-xs">
              <span className="text-muted mr-1">Sort:</span>
              {(['due', 'balance', 'rate', 'closure'] as SortKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortBy(k)}
                  className={`px-2.5 py-1 rounded-ctrl capitalize font-medium ${
                    sortBy === k ? 'bg-water-soft text-water' : 'text-muted hover:text-ink'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-line">
            {activeLoans.map(({ loan, proj }) => {
              const repaidPct =
                loan.originalPrincipal && D(loan.originalPrincipal).gt(0) && loan.currentOutstanding
                  ? Math.max(
                      0,
                      Math.min(
                        100,
                        D(loan.originalPrincipal)
                          .minus(D(loan.currentOutstanding))
                          .div(D(loan.originalPrincipal))
                          .mul(100)
                          .toNumber()
                      )
                    )
                  : 0;
              return (
                <div
                  key={loan.id}
                  onClick={() => setOverlay({ type: 'loan_detail', id: loan.id })}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 py-4 border-b border-line hover:bg-elevated/60 -mx-2 px-2 rounded-ctrl cursor-pointer transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-semibold text-base text-ink">{loan.name}</span>
                      <span className="text-xs text-muted">{loan.lender}</span>
                      {loan.interestRate && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-elevated text-muted tabular-nums">
                          {loan.interestRate}%
                        </span>
                      )}
                      {!loan.scheduleConfirmed && <StatusChip status="unconfirmed" />}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-muted tabular-nums flex-wrap">
                      <span>EMI {loan.emiAmount ? formatMoney(loan.emiAmount, { currency, locale, privacy }) : 'Not entered'}</span>
                      <span>·</span>
                      <span>Due day {loan.emiDueDay ?? '—'}</span>
                      {proj.expectedClosureDate && (
                        <>
                          <span>·</span>
                          <span>Closes ≈ {formatMonthYear(proj.expectedClosureDate)}</span>
                        </>
                      )}
                    </div>
                    {repaidPct > 0 && (
                      <div className="mt-2 flex items-center gap-2 max-w-sm">
                        <div className="flex-1 h-1.5 rounded-full bg-line overflow-hidden">
                          <div className="h-full bg-paid rounded-full" style={{ width: `${repaidPct}%` }} />
                        </div>
                        <span className="text-[10px] text-muted tabular-nums">{Math.round(repaidPct)}% repaid</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="sm:text-right">
                      <div className="font-display text-lg font-bold text-ink tabular-nums">
                        <MoneyText value={loan.currentOutstanding} currency={currency} locale={locale} privacy={privacy} />
                      </div>
                      <span className="text-[11px] text-muted">outstanding</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecordPayment({ liabilityKind: 'loan', liabilityId: loan.id });
                      }}
                      className="h-9 px-3 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
                    >
                      Record
                    </button>
                    <ChevronRight className="w-4 h-4 text-muted hidden sm:block" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* CREDIT CARDS SECTION (separate from EMI loans!) */}
      {vis.hasCards && (
        <section>
          <h3 className="font-display text-lg font-bold text-ink mb-3">Credit cards</h3>
          <div className="border-t border-line">
            {data.creditCards.map((card) => {
              const m = getCreditCardMetrics(card, data.statements, data.payments);
              return (
                <div
                  key={card.id}
                  onClick={() => setOverlay({ type: 'card_detail', id: card.id })}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 py-4 border-b border-line hover:bg-elevated/60 -mx-2 px-2 rounded-ctrl cursor-pointer transition"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-semibold text-base text-ink">{card.name}</span>
                      <span className="text-xs text-muted">{card.bankName}</span>
                      {m.isStatementCleared && <StatusChip status="paid" label="Statement cleared" />}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-muted tabular-nums">
                      <span>
                        Statement left:{' '}
                        <strong className="text-ink">
                          <MoneyText value={m.statementRemaining} currency={currency} locale={locale} privacy={privacy} />
                        </strong>
                      </span>
                      <span>
                        Min due left:{' '}
                        <strong className={m.isMinimumSatisfied ? 'text-paid' : 'text-sun-ink'}>
                          <MoneyText value={m.minimumDueRemaining} currency={currency} locale={locale} privacy={privacy} />
                        </strong>
                      </span>
                      {card.nextDueDate && <span>Due {formatShortDate(card.nextDueDate)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="sm:text-right">
                      <div className="font-display text-lg font-bold text-ink tabular-nums">
                        {formatMoney(m.totalOutstanding, { currency, locale, privacy })}
                      </div>
                      <span className="text-[11px] text-muted">total outstanding</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecordPayment({ liabilityKind: 'credit_card', liabilityId: card.id });
                      }}
                      className="h-9 px-3 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
                    >
                      Record
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* PAY LATER SECTION */}
      {vis.hasPayLater && (
        <section>
          <h3 className="font-display text-lg font-bold text-ink mb-3">Pay later</h3>
          <div className="border-t border-line">
            {data.payLater.map((pl) => {
              const leftCount = pl.instalments.filter((i) => i.status !== 'paid').length;
              return (
                <div
                  key={pl.id}
                  onClick={() => setOverlay({ type: 'paylater_detail', id: pl.id })}
                  className="flex items-center justify-between gap-3 py-4 border-b border-line hover:bg-elevated/60 -mx-2 px-2 rounded-ctrl cursor-pointer transition"
                >
                  <div>
                    <div className="font-display font-semibold text-base text-ink">{pl.provider}</div>
                    <div className="text-xs text-muted mt-0.5 tabular-nums">
                      {leftCount > 0 ? `${leftCount} instalment${leftCount > 1 ? 's' : ''} remaining` : 'Flexible balance'}
                      {pl.nextDueDate ? ` · Next due ${formatShortDate(pl.nextDueDate)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display text-lg font-bold text-ink tabular-nums">
                      {formatMoney(pl.totalOutstanding, { currency, locale, privacy })}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecordPayment({ liabilityKind: 'pay_later', liabilityId: pl.id });
                      }}
                      className="h-9 px-3 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
                    >
                      Record
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
