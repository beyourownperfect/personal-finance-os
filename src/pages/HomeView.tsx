import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  SlidersHorizontal,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  buildDueItems,
  buildExpectedIncomeEvents,
  buildMeltSeries,
  calculateDebtSummary,
  calculateMonthlyCashFlow,
  calculateRunway,
  getLiquidCashBalance,
  getModuleVisibility,
  getTotalBankBalance,
} from '../lib/finance/engine';
import { addDays, formatFullMonthYear, formatMonthYear, formatShortDate, monthKey } from '../lib/dates';
import { addMoney, D, formatMoney, subMoney } from '../lib/finance/money';
import { Waterline } from '../components/charts/Waterline';
import { MeltChart } from '../components/charts/MeltChart';
import { CashTrailRow, PayoffHorizon } from '../components/charts/Visuals';
import { MoneyText } from '../components/ui/MoneyText';
import type { WidgetId } from '../types/finance';

export const HomeView: React.FC = () => {
  const {
    data,
    today,
    openRecordPayment,
    openAddModal,
    setTab,
    setOverlay,
    updateSettings,
  } = useFinance();

  const [showHow, setShowHow] = useState(false);
  const [customising, setCustomising] = useState(false);

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;
  const vis = useMemo(() => getModuleVisibility(data), [data]);

  const runway = useMemo(
    () => calculateRunway(data, today, 30, { useNextPayDate: true }),
    [data, today]
  );
  const debtSummary = useMemo(() => calculateDebtSummary(data, today), [data, today]);
  const bankTotal = useMemo(() => getTotalBankBalance(data.accounts), [data.accounts]);
  const liquidCash = useMemo(() => getLiquidCashBalance(data.accounts), [data.accounts]);
  const hasReserves = useMemo(() => data.accounts.some((a) => !a.isArchived && a.type === 'deposit'), [data.accounts]);
  const thisMonthCf = useMemo(() => calculateMonthlyCashFlow(data, monthKey(today)), [data, today]);
  const meltBase = useMemo(() => buildMeltSeries(data.loans, data.payments, today, undefined, 36), [data, today]);

  const netWorth = useMemo(
    () => (vis.hasAccounts && vis.hasDebts ? subMoney(bankTotal, debtSummary.totalOutstanding) : null),
    [vis.hasAccounts, vis.hasDebts, bankTotal, debtSummary.totalOutstanding]
  );

  // Dedicated Next 15 Days summary ("what money do I absolutely need in the next 15 days?")
  const next15 = useMemo(() => {
    const end15 = addDays(today, 15);
    const items = buildDueItems(data, addDays(today, -31), end15, today).filter((d) => d.status !== 'paid');
    const mustHaveTotal = addMoney(...items.map((i) => i.remainingAmount));
    const income15 = buildExpectedIncomeEvents(data.recurring, today, end15);
    const incomeTotal = addMoney(...income15.map((i) => i.amount));
    const net15 = subMoney(addMoney(liquidCash, incomeTotal), mustHaveTotal);
    return {
      endDate: end15,
      items,
      mustHaveTotal,
      incomeTotal,
      net15,
      isCovered: D(net15).gte(0),
    };
  }, [data, today, liquidCash]);

  // Build up to 5 upcoming/overdue dues with running cash-after for the Cash Trail
  const nextTrail = useMemo(() => {
    const dues = buildDueItems(data, addDays(today, -31), addDays(today, 45), today)
      .filter((d) => d.status !== 'paid')
      .slice(0, 5);
    let running = D(liquidCash);
    const maxRef = Math.max(1, D(liquidCash).toNumber());
    return dues.map((item) => {
      running = running.minus(D(item.remainingAmount));
      return { item, cashAfter: running.toFixed(2), maxRef };
    });
  }, [data, today, liquidCash]);

  const widgets = useMemo(
    () => [...(data.settings.widgets ?? [])].sort((a, b) => a.order - b.order),
    [data.settings.widgets]
  );

  const isVisible = (id: WidgetId) => widgets.find((w) => w.id === id)?.visible ?? true;

  const toggleWidget = (id: WidgetId) => {
    updateSettings({
      widgets: widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
    });
  };

  const moveWidget = (id: WidgetId, dir: -1 | 1) => {
    const idx = widgets.findIndex((w) => w.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateSettings({ widgets: copy.map((w, i) => ({ ...w, order: i })) });
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Quick Entry Action Strip + Payday Cycle Fresh Start */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddModal('transaction')}
            className="h-9 px-3 rounded-ctrl border border-paid/40 bg-paid-soft text-paid text-xs font-semibold hover:opacity-90 transition"
          >
            ＋ Income / Expense
          </button>
          <button
            type="button"
            onClick={() => openRecordPayment()}
            className="h-9 px-3 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90 transition"
          >
            Record debt payment
          </button>
          <button
            type="button"
            onClick={() => openAddModal('menu')}
            className="h-9 px-3 rounded-ctrl border border-line bg-surface text-ink text-xs font-semibold hover:bg-elevated transition"
          >
            ＋ Loan / Card / Account
          </button>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-xs text-muted hidden md:block">
            {runway.horizonReason} · Ends {formatShortDate(runway.horizonEndDate)}
          </p>
          <button
            type="button"
            onClick={() => setCustomising((v) => !v)}
            className={`h-8 px-2.5 rounded-ctrl border text-xs font-medium inline-flex items-center gap-1.5 transition ${
              customising ? 'border-water bg-water-soft text-water' : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customise
          </button>
        </div>
      </div>

      {/* Payday Fresh Start Cycle strip (if salary schedule exists) */}
      {(() => {
        const sal = data.recurring.find((r) => r.active && r.kind === 'income');
        if (!sal) return null;
        return (
          <div className="px-4 py-2.5 rounded-panel border border-paid/25 bg-paid-soft/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-ink">
              <strong className="text-paid">Fresh-start pay cycle:</strong> {sal.name} on the{' '}
              <strong>{sal.dayOfMonth}th</strong> (shifts to Friday on weekends) ·{' '}
              {formatMoney(sal.amount, { currency, locale, privacy })}
            </span>
            <button
              type="button"
              onClick={() => openAddModal('recurring', sal.id)}
              className="text-paid font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Edit salary schedule
            </button>
          </div>
        );
      })()}

      {/* Inline Dashboard Customiser */}
      {customising && (
        <div className="p-4 rounded-panel border border-water/30 bg-water-soft/30 animate-fade no-print">
          <p className="text-xs font-semibold text-ink mb-2.5">Show, hide, or reorder Home panels</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {widgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-ctrl bg-surface border border-line text-xs"
              >
                <button
                  type="button"
                  onClick={() => toggleWidget(w.id)}
                  className="flex items-center gap-2 font-medium text-ink truncate"
                >
                  {w.visible ? <Eye className="w-3.5 h-3.5 text-water" /> : <EyeOff className="w-3.5 h-3.5 text-muted" />}
                  <span className={w.visible ? '' : 'line-through text-muted'}>{w.label}</span>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidget(w.id, -1)}
                    className="p-1 text-muted hover:text-ink disabled:opacity-30"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === widgets.length - 1}
                    onClick={() => moveWidget(w.id, 1)}
                    className="p-1 text-muted hover:text-ink disabled:opacity-30"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TOP BAND: Arrange Headline (4 col) + Waterline Runway (8 col) */}
      {(isVisible('arrange') || isVisible('waterline')) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {isVisible('arrange') && (
            <section className={`${isVisible('waterline') && vis.hasDue ? 'lg:col-span-4' : 'lg:col-span-12'} space-y-4`}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2">
                  {runway.isCovered ? 'Cash outlook' : 'Action needed'}
                </p>

                {/* Signature Bricolage Grotesque full-sentence headline */}
                <h2 className="font-display text-3xl sm:text-4xl font-bold leading-[1.08] tracking-tight text-ink">
                  {!vis.hasDue ? (
                    <>
                      {formatMoney(liquidCash, { currency, locale, privacy })} on hand.
                    </>
                  ) : runway.isCovered ? (
                    <>
                      Covered,{' '}
                      <span className="text-paid tabular-nums">
                        ≈ {formatMoney(runway.leftAfterDues, { currency, locale, privacy })}
                      </span>{' '}
                      left.
                    </>
                  ) : (
                    <>
                      <span className="text-overdue tabular-nums">
                        {formatMoney(runway.toArrange, { currency, locale, privacy })}
                      </span>{' '}
                      to arrange by {formatShortDate(runway.firstShortfallDate || runway.horizonEndDate)}.
                    </>
                  )}
                </h2>

                {runway.excludesUnknownCount > 0 && (
                  <p className="text-xs text-sun-ink mt-2">
                    Excludes {runway.excludesUnknownCount} active loan{runway.excludesUnknownCount > 1 ? 's' : ''} with no EMI entered.
                  </p>
                )}
              </div>

              {/* Quiet hairline summary metrics */}
              <div className="border-t border-line pt-3.5 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-muted">{hasReserves ? 'Spendable cash' : 'Cash now'}</span>
                  <span className="font-semibold text-ink tabular-nums text-lg">
                    <MoneyText value={liquidCash} currency={currency} locale={locale} privacy={privacy} />
                  </span>
                </div>
                {vis.hasDue && (
                  <div>
                    <span className="block text-xs text-muted">Unpaid dues</span>
                    <span className="font-semibold text-ink tabular-nums text-lg">
                      <MoneyText value={runway.unpaidDue} currency={currency} locale={locale} privacy={privacy} />
                    </span>
                  </div>
                )}
              </div>

              {/* Expandable "How this is worked out" */}
              {vis.hasDue && (
                <div className="border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowHow((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                  >
                    <span>How this is worked out</span>
                    {showHow ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {showHow && (
                    <div className="mt-2.5 p-3 rounded-panel bg-surface border border-line text-xs space-y-1.5 text-muted animate-fade tabular-nums">
                      <div className="flex justify-between">
                        <span>Bank &amp; cash today</span>
                        <span className="text-ink font-medium">{formatMoney(runway.currentCash, { currency, locale, privacy })}</span>
                      </div>
                      {D(runway.expectedIncomeInWindow).gt(0) && (
                        <div className="flex justify-between">
                          <span>+ Expected income in window</span>
                          <span className="text-paid font-medium">≈ {formatMoney(runway.expectedIncomeInWindow, { currency, locale, privacy })}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>− Unpaid dues ({runway.horizonReason})</span>
                        <span className="text-ink font-medium">−{formatMoney(runway.unpaidDue, { currency, locale, privacy })}</span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-line font-semibold text-ink">
                        <span>≈ Left after dues</span>
                        <span className={runway.isCovered ? 'text-paid' : 'text-overdue'}>
                          ≈ {formatMoney(runway.leftAfterDues, { currency, locale, privacy })}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {isVisible('waterline') && vis.hasDue && (
            <section className={`${isVisible('arrange') ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
              <div className="hidden sm:block">
                <Waterline
                  runway={runway}
                  currency={currency}
                  locale={locale}
                  privacy={privacy}
                  height={235}
                  onSelectDay={() => setTab('due')}
                />
              </div>
              <div className="sm:hidden">
                <Waterline
                  runway={calculateRunway(data, today, 14, { useNextPayDate: false })}
                  currency={currency}
                  locale={locale}
                  privacy={privacy}
                  compact
                  onSelectDay={() => setTab('due')}
                />
              </div>
            </section>
          )}
        </div>
      )}

      {/* NEXT 15 DAYS — MONEY ABSOLUTELY NEEDED */}
      {isVisible('next_15_days') && vis.hasDue && (
        <section className="p-4 sm:p-5 rounded-panel border border-line bg-surface space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-water">
                Next 15 days ({formatShortDate(today)} → {formatShortDate(next15.endDate)})
              </span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-0.5">
                <h3 className="font-display text-xl sm:text-2xl font-bold text-ink tabular-nums">
                  {formatMoney(next15.mustHaveTotal, { currency, locale, privacy })} needed
                </h3>
                <span className={`text-xs font-semibold tabular-nums ${next15.isCovered ? 'text-paid' : 'text-overdue'}`}>
                  {next15.isCovered
                    ? `Covered (≈ ${formatMoney(next15.net15, { currency, locale, privacy })} left after 15d)`
                    : `Short by ${formatMoney(D(next15.net15).abs(), { currency, locale, privacy })}`}
                </span>
              </div>
            </div>
            <div className="text-xs text-muted tabular-nums">
              {hasReserves ? 'Spendable' : 'Cash now'} {formatMoney(liquidCash, { currency, locale, privacy })}
              {D(next15.incomeTotal).gt(0) && (
                <span className="text-paid font-medium">
                  {' '}+ {formatMoney(next15.incomeTotal, { currency, locale, privacy })} income
                </span>
              )}
            </div>
          </div>

          {next15.items.length === 0 ? (
            <p className="text-xs text-paid font-medium">Nothing unpaid due in the next 15 days.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {next15.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-ctrl bg-elevated border border-line text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-ink block truncate">{item.name}</span>
                    <span className="text-[11px] text-muted">{formatShortDate(item.dueDate)}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-ink tabular-nums">
                      {formatMoney(item.remainingAmount, { currency, locale, privacy })}
                    </span>
                    <button
                      type="button"
                      onClick={() => openRecordPayment({ dueItem: item })}
                      className="px-2 py-1 rounded bg-water text-white text-[11px] font-semibold hover:opacity-90"
                    >
                      Pay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* POSITION STRIP (hairline ledger, no card grid clutter) */}
      {isVisible('position') && (
        <section className="border-y border-line py-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {vis.hasAccounts && (
              <button type="button" onClick={() => setTab('money')} className="text-left group">
                <span className="block text-xs text-muted mb-1">{hasReserves ? 'Total assets (incl. FD/PF)' : 'Bank & cash'}</span>
                <span className="font-display text-2xl font-bold text-ink group-hover:text-water transition tabular-nums">
                  <MoneyText value={bankTotal} currency={currency} locale={locale} privacy={privacy} />
                </span>
              </button>
            )}
            {vis.hasDebts && (
              <button type="button" onClick={() => setTab('debts')} className="text-left group">
                <span className="block text-xs text-muted mb-1">Total debt</span>
                <span className="font-display text-2xl font-bold text-ink group-hover:text-water transition tabular-nums">
                  <MoneyText value={debtSummary.totalOutstanding} currency={currency} locale={locale} privacy={privacy} />
                </span>
              </button>
            )}
            {netWorth !== null && (
              <div className="text-left">
                <span className="block text-xs text-muted mb-1">Net worth</span>
                <span className={`font-display text-2xl font-bold tabular-nums ${D(netWorth).isNegative() ? 'text-overdue' : 'text-paid'}`}>
                  <MoneyText value={netWorth} currency={currency} locale={locale} privacy={privacy} />
                </span>
              </div>
            )}
            {vis.hasLoans && debtSummary.debtFreeDate && (
              <button type="button" onClick={() => setOverlay({ type: 'what_if' })} className="text-left group">
                <span className="block text-xs text-muted mb-1">Est. debt-free</span>
                <span className="font-display text-2xl font-bold text-ink group-hover:text-scenario transition">
                  ≈ {formatMonthYear(debtSummary.debtFreeDate)}
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* MIDDLE BAND: Next Payments Cash Trail (5 col) + Melt & Payoff Horizon (7 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {isVisible('next_payments') && vis.hasDue && (
          <section className="lg:col-span-5">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="font-display text-lg font-bold text-ink">Next payments</h3>
              <button
                type="button"
                onClick={() => setTab('due')}
                className="text-xs font-semibold text-water hover:opacity-80"
              >
                Full calendar →
              </button>
            </div>
            {nextTrail.length === 0 ? (
              <p className="text-sm text-muted py-4 border-t border-line">All upcoming dues are settled.</p>
            ) : (
              <div className="border-t border-line">
                {nextTrail.map(({ item, cashAfter, maxRef }) => (
                  <CashTrailRow
                    key={item.id}
                    item={item}
                    cashAfter={cashAfter}
                    maxCashRef={maxRef}
                    today={today}
                    currency={currency}
                    locale={locale}
                    privacy={privacy}
                    onRecord={(d) => openRecordPayment({ dueItem: d })}
                    onOpenLiability={(d) => {
                      if (d.liabilityKind === 'loan') setOverlay({ type: 'loan_detail', id: d.liabilityId });
                      else if (d.liabilityKind === 'credit_card') setOverlay({ type: 'card_detail', id: d.liabilityId });
                      else if (d.liabilityKind === 'pay_later') setOverlay({ type: 'paylater_detail', id: d.liabilityId });
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {isVisible('payoff_horizon') && vis.hasLoans && (
          <section className={`${isVisible('next_payments') && vis.hasDue ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
            <div>
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="font-display text-lg font-bold text-ink">Debt melt trajectory</h3>
                <button
                  type="button"
                  onClick={() => setOverlay({ type: 'what_if' })}
                  className="text-xs font-semibold text-scenario hover:opacity-80"
                >
                  Open What-if lab →
                </button>
              </div>
              <MeltChart
                baseMonths={meltBase.months}
                loans={data.loans}
                currency={currency}
                locale={locale}
                privacy={privacy}
                height={195}
              />
            </div>

            <div className="pt-2 border-t border-line">
              <h4 className="font-display text-sm font-bold text-ink mb-3">Payoff horizon</h4>
              <PayoffHorizon
                loans={data.loans}
                payments={data.payments}
                today={today}
                currency={currency}
                locale={locale}
                privacy={privacy}
                onSelectLoan={(id) => setOverlay({ type: 'loan_detail', id })}
              />
            </div>
          </section>
        )}
      </div>

      {/* THIS MONTH STRIP */}
      {isVisible('this_month') && (vis.hasCashFlow || data.payments.length > 0) && (
        <section className="border-t border-line pt-5">
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="font-display text-base font-bold text-ink">
              {formatFullMonthYear(today)} so far
            </h3>
            <span className="text-[11px] text-muted">Actual recorded figures</span>
          </div>
          <div className="grid grid-cols-3 gap-4 sm:gap-8">
            <div>
              <span className="block text-xs text-muted">Income</span>
              <span className="font-display text-xl sm:text-2xl font-bold text-paid tabular-nums">
                <MoneyText value={thisMonthCf.income} currency={currency} locale={locale} privacy={privacy} />
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted">Spending</span>
              <span className="font-display text-xl sm:text-2xl font-bold text-ink tabular-nums">
                <MoneyText value={thisMonthCf.expenses} currency={currency} locale={locale} privacy={privacy} />
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted">Paid to debt</span>
              <span className="font-display text-xl sm:text-2xl font-bold text-water tabular-nums">
                <MoneyText value={thisMonthCf.debtPaid} currency={currency} locale={locale} privacy={privacy} />
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
