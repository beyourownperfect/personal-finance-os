import React, { useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import {
  buildMeltSeries,
  calculateDebtSummary,
  calculateMonthlyCashFlow,
  getModuleVisibility,
  getTotalBankBalance,
} from '../lib/finance/engine';
import { formatMonthYear, monthKey, shiftMonthKey } from '../lib/dates';
import { D, formatMoney, subMoney } from '../lib/finance/money';
import { arrayToCSV, triggerDownload } from '../lib/storage/repository';
import { ChartFrame } from '../components/ui/Primitives';
import { MeltChart } from '../components/charts/MeltChart';

export const AnalyticsView: React.FC = () => {
  const { data, today, setOverlay } = useFinance();
  const vis = useMemo(() => getModuleVisibility(data), [data]);

  const availableTabs = useMemo(() => {
    const t: { id: 'debt' | 'payments' | 'cashflow' | 'position'; label: string }[] = [];
    if (vis.hasDebts) t.push({ id: 'debt', label: 'Debt' });
    if (data.payments.length > 0) t.push({ id: 'payments', label: 'Payments' });
    if (vis.hasCashFlow) t.push({ id: 'cashflow', label: 'Cash flow' });
    if (vis.hasAccounts || vis.hasDebts) t.push({ id: 'position', label: 'Position' });
    return t;
  }, [vis, data.payments.length]);

  const [tab, setTab] = useState<'debt' | 'payments' | 'cashflow' | 'position'>(availableTabs[0]?.id ?? 'debt');
  const [rangeMonths, setRangeMonths] = useState<3 | 6 | 12>(6);
  const [lenderFilter, setLenderFilter] = useState('all');

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const debtSummary = useMemo(() => calculateDebtSummary(data, today), [data, today]);
  const bankTotal = useMemo(() => getTotalBankBalance(data.accounts), [data.accounts]);
  const filteredLoans = useMemo(
    () => (lenderFilter === 'all' ? data.loans : data.loans.filter((l) => l.lender === lenderFilter)),
    [data.loans, lenderFilter]
  );
  const meltSeries = useMemo(
    () => buildMeltSeries(filteredLoans, data.payments, today, undefined, Math.max(18, rangeMonths * 4)),
    [filteredLoans, data.payments, today, rangeMonths]
  );

  // Payment history grouped by month
  const monthlyPayments = useMemo(() => {
    const curYm = monthKey(today);
    return Array.from({ length: rangeMonths }).map((_, idx) => {
      const ym = shiftMonthKey(curYm, -(rangeMonths - 1 - idx));
      const rows = data.payments.filter((p) => !p.isVoided && p.status !== 'failed' && monthKey(p.paymentDate) === ym && (lenderFilter === 'all' || true));
      const total = rows.reduce((acc, p) => acc.plus(D(p.amount)), D(0));
      const loanAmt = rows.filter((p) => p.liabilityKind === 'loan').reduce((acc, p) => acc.plus(D(p.amount)), D(0));
      const cardAmt = rows.filter((p) => p.liabilityKind === 'credit_card').reduce((acc, p) => acc.plus(D(p.amount)), D(0));
      const otherAmt = total.minus(loanAmt).minus(cardAmt);
      return {
        ym,
        total: total.toFixed(2),
        loanAmt: loanAmt.toFixed(2),
        cardAmt: cardAmt.toFixed(2),
        otherAmt: otherAmt.toFixed(2),
        count: rows.length,
      };
    });
  }, [data.payments, today, rangeMonths, lenderFilter]);

  // Cash flow trend
  const cfTrend = useMemo(() => {
    const curYm = monthKey(today);
    return Array.from({ length: rangeMonths }).map((_, idx) => {
      const ym = shiftMonthKey(curYm, -(rangeMonths - 1 - idx));
      return calculateMonthlyCashFlow(data, ym);
    });
  }, [data, today, rangeMonths]);

  const lenders = useMemo(
    () => Array.from(new Set(data.loans.map((l) => l.lender))).filter(Boolean),
    [data.loans]
  );

  const maxPay = Math.max(1, ...monthlyPayments.map((m) => D(m.total).toNumber()));
  const maxCf = Math.max(1, ...cfTrend.map((c) => Math.max(D(c.income).toNumber(), D(c.expenses).plus(D(c.debtPaid)).toNumber())));

  const activeTab = availableTabs.some((t) => t.id === tab) ? tab : availableTabs[0]?.id;

  return (
    <div className="space-y-6 pb-10">
      {/* Global filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="flex flex-wrap gap-1.5">
          {availableTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-9 px-3.5 rounded-ctrl text-xs font-semibold border transition ${
                activeTab === t.id
                  ? 'bg-water border-water text-white'
                  : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {lenders.length > 1 && (
            <select
              value={lenderFilter}
              onChange={(e) => setLenderFilter(e.target.value)}
              className="h-9 px-2.5 rounded-ctrl border border-line bg-surface text-xs text-ink"
            >
              <option value="all">All lenders</option>
              {lenders.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          )}
          <div className="inline-flex rounded-ctrl border border-line bg-surface p-0.5">
            {([3, 6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setRangeMonths(m)}
                className={`px-2.5 h-8 rounded-[6px] text-xs font-semibold ${rangeMonths === m ? 'bg-water-soft text-water' : 'text-muted'}`}
              >
                {m}M
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* DEBT TAB */}
      {activeTab === 'debt' && (
        <div className="space-y-8">
          <ChartFrame
            title={`Total active debt ${formatMoney(debtSummary.totalOutstanding, { currency, locale, privacy })} across ${debtSummary.lenderBreakdown.length} lender${debtSummary.lenderBreakdown.length !== 1 ? 's' : ''}`}
            period={`Projected payoff trajectory · ${currency} · Forecast`}
            onExportCSV={() => {
              const csv = arrayToCSV(
                ['Month', 'Total Projected Balance'],
                meltSeries.months.map((m) => [m.ym, m.total])
              );
              triggerDownload(csv, `debt-melt-${today}.csv`, 'text/csv');
            }}
            tableView={
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line text-muted text-left">
                    <th className="p-2.5">Month</th>
                    <th className="p-2.5 text-right">Projected balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {meltSeries.months.slice(0, 18).map((m) => (
                    <tr key={m.ym}>
                      <td className="p-2.5">{formatMonthYear(m.ym)}</td>
                      <td className="p-2.5 text-right">{formatMoney(m.total, { currency, locale, privacy })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          >
            <MeltChart
              baseMonths={meltSeries.months}
              loans={filteredLoans}
              currency={currency}
              locale={locale}
              privacy={privacy}
            />
          </ChartFrame>

          <ChartFrame
            title="Outstanding balance by lender"
            period={`As of ${today} · Actual recorded balances`}
            onExportCSV={() => {
              const csv = arrayToCSV(
                ['Lender', 'Amount', 'Share %'],
                debtSummary.lenderBreakdown.map((l) => [l.lender, l.amount, l.sharePercent])
              );
              triggerDownload(csv, `lender-split-${today}.csv`, 'text/csv');
            }}
            tableView={
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line text-muted text-left">
                    <th className="p-2.5">Lender</th>
                    <th className="p-2.5 text-right">Outstanding</th>
                    <th className="p-2.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {debtSummary.lenderBreakdown.map((l) => (
                    <tr key={l.lender}>
                      <td className="p-2.5">{l.lender}</td>
                      <td className="p-2.5 text-right">{formatMoney(l.amount, { currency, locale, privacy })}</td>
                      <td className="p-2.5 text-right">{l.sharePercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          >
            <div className="space-y-3 p-4 rounded-panel border border-line bg-surface">
              {debtSummary.lenderBreakdown.map((l) => (
                <div key={l.lender}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-ink">{l.lender}</span>
                    <span className="tabular-nums font-semibold text-ink">
                      {formatMoney(l.amount, { currency, locale, privacy })}{' '}
                      <span className="text-muted font-normal text-xs">({l.sharePercent}%)</span>
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-elevated overflow-hidden">
                    <div className="h-full bg-water rounded-full" style={{ width: `${l.sharePercent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </ChartFrame>

          <div className="flex justify-end">
            <button type="button" onClick={() => setOverlay({ type: 'what_if' })} className="text-xs font-semibold text-scenario underline underline-offset-2">
              Model extra payments in What-if Lab →
            </button>
          </div>
        </div>
      )}

      {/* PAYMENTS TAB */}
      {activeTab === 'payments' && (
        <ChartFrame
          title={`Payments recorded over last ${rangeMonths} months`}
          period={`Grouped by liability type · Actual recorded entries`}
          legend={[
            { label: 'Loans', color: 'var(--water)' },
            { label: 'Credit cards', color: 'var(--sun)' },
            { label: 'Pay later / Bills', color: 'var(--paid)' },
          ]}
          onExportCSV={() => {
            const csv = arrayToCSV(
              ['Month', 'Loans', 'Credit Cards', 'Other', 'Total'],
              monthlyPayments.map((m) => [m.ym, m.loanAmt, m.cardAmt, m.otherAmt, m.total])
            );
            triggerDownload(csv, `payments-trend-${today}.csv`, 'text/csv');
          }}
          tableView={
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line text-muted text-left">
                  <th className="p-2.5">Month</th>
                  <th className="p-2.5 text-right">Loans</th>
                  <th className="p-2.5 text-right">Cards</th>
                  <th className="p-2.5 text-right">Pay later / Bills</th>
                  <th className="p-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {monthlyPayments.map((m) => (
                  <tr key={m.ym}>
                    <td className="p-2.5">{formatMonthYear(m.ym)}</td>
                    <td className="p-2.5 text-right">{formatMoney(m.loanAmt, { currency, locale, privacy })}</td>
                    <td className="p-2.5 text-right">{formatMoney(m.cardAmt, { currency, locale, privacy })}</td>
                    <td className="p-2.5 text-right">{formatMoney(m.otherAmt, { currency, locale, privacy })}</td>
                    <td className="p-2.5 text-right font-semibold">{formatMoney(m.total, { currency, locale, privacy })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <div className="p-5 rounded-panel border border-line bg-surface">
            <div className="flex items-end gap-3 sm:gap-5 h-52">
              {monthlyPayments.map((m) => {
                const lPct = (D(m.loanAmt).toNumber() / maxPay) * 100;
                const cPct = (D(m.cardAmt).toNumber() / maxPay) * 100;
                const oPct = (D(m.otherAmt).toNumber() / maxPay) * 100;
                return (
                  <div key={m.ym} className="flex-1 flex flex-col items-center gap-2 h-full justify-end min-w-0">
                    <span className="text-[10px] font-semibold text-ink tabular-nums truncate max-w-full">
                      {D(m.total).gt(0) ? formatMoney(m.total, { currency, locale, privacy, compact: true }) : ''}
                    </span>
                    <div className="w-full max-w-[46px] flex flex-col-reverse rounded-t-ctrl overflow-hidden bg-elevated h-[78%]">
                      <div style={{ height: `${lPct}%`, backgroundColor: 'var(--water)' }} title={`Loans: ${m.loanAmt}`} />
                      <div style={{ height: `${cPct}%`, backgroundColor: 'var(--sun)' }} title={`Cards: ${m.cardAmt}`} />
                      <div style={{ height: `${oPct}%`, backgroundColor: 'var(--paid)' }} title={`Other: ${m.otherAmt}`} />
                    </div>
                    <span className="text-[11px] text-muted">{formatMonthYear(m.ym).split(' ')[0]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </ChartFrame>
      )}

      {/* CASH FLOW TAB */}
      {activeTab === 'cashflow' && (
        <ChartFrame
          title={`Income vs outflows (${rangeMonths} months)`}
          period="Internal transfers & card bill settlements excluded from double-counting"
          legend={[
            { label: 'Income', color: 'var(--paid)' },
            { label: 'Spending', color: 'var(--ink)' },
            { label: 'Debt paid', color: 'var(--water)' },
          ]}
          onExportCSV={() => {
            const csv = arrayToCSV(
              ['Month', 'Income', 'Expenses', 'Debt Paid', 'Net'],
              cfTrend.map((c) => [c.ym, c.income, c.expenses, c.debtPaid, c.netCashFlow])
            );
            triggerDownload(csv, `cashflow-trend-${today}.csv`, 'text/csv');
          }}
          tableView={
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line text-muted text-left">
                  <th className="p-2.5">Month</th>
                  <th className="p-2.5 text-right">Income</th>
                  <th className="p-2.5 text-right">Expenses</th>
                  <th className="p-2.5 text-right">Debt paid</th>
                  <th className="p-2.5 text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {cfTrend.map((c) => (
                  <tr key={c.ym}>
                    <td className="p-2.5">{formatMonthYear(c.ym)}</td>
                    <td className="p-2.5 text-right text-paid">{formatMoney(c.income, { currency, locale, privacy })}</td>
                    <td className="p-2.5 text-right">{formatMoney(c.expenses, { currency, locale, privacy })}</td>
                    <td className="p-2.5 text-right text-water">{formatMoney(c.debtPaid, { currency, locale, privacy })}</td>
                    <td className="p-2.5 text-right font-semibold">{formatMoney(c.netCashFlow, { currency, locale, privacy })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <div className="p-5 rounded-panel border border-line bg-surface">
            <div className="flex items-end gap-4 h-52">
              {cfTrend.map((c) => {
                const incH = (D(c.income).toNumber() / maxCf) * 100;
                const expH = (D(c.expenses).toNumber() / maxCf) * 100;
                const debtH = (D(c.debtPaid).toNumber() / maxCf) * 100;
                return (
                  <div key={c.ym} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1 h-[84%]">
                      <div className="w-3.5 sm:w-5 rounded-t bg-paid" style={{ height: `${Math.max(2, incH)}%` }} title={`Income: ${c.income}`} />
                      <div className="w-3.5 sm:w-5 rounded-t overflow-hidden flex flex-col-reverse" style={{ height: `${Math.max(2, expH + debtH)}%` }}>
                        <div className="bg-ink/80 w-full" style={{ height: `${expH + debtH > 0 ? (expH / (expH + debtH)) * 100 : 0}%` }} />
                        <div className="bg-water w-full" style={{ height: `${expH + debtH > 0 ? (debtH / (expH + debtH)) * 100 : 0}%` }} />
                      </div>
                    </div>
                    <span className="text-[11px] text-muted">{formatMonthYear(c.ym).split(' ')[0]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </ChartFrame>
      )}

      {/* POSITION TAB */}
      {activeTab === 'position' && (() => {
        const net = subMoney(bankTotal, debtSummary.totalOutstanding);
        const maxSide = Math.max(1, D(bankTotal).toNumber(), D(debtSummary.totalOutstanding).toNumber());
        return (
          <div className="space-y-6">
            <div className="p-6 rounded-panel border border-line bg-surface space-y-5">
              <div>
                <span className="text-xs text-muted uppercase tracking-wider font-semibold">Current net position</span>
                <p className={`font-display text-4xl font-bold tabular-nums mt-1 ${D(net).isNegative() ? 'text-overdue' : 'text-paid'}`}>
                  {formatMoney(net, { currency, locale, privacy })}
                </p>
                <p className="text-xs text-muted mt-1">
                  Calculated strictly from entered bank/cash assets minus active loans, credit cards, and pay-later balances.
                </p>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-paid">Assets (Bank &amp; Cash)</span>
                    <span className="tabular-nums font-semibold">{formatMoney(bankTotal, { currency, locale, privacy })}</span>
                  </div>
                  <div className="h-4 rounded-full bg-elevated overflow-hidden">
                    <div className="h-full bg-paid rounded-full" style={{ width: `${(D(bankTotal).toNumber() / maxSide) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-overdue">Liabilities (All Debt)</span>
                    <span className="tabular-nums font-semibold">{formatMoney(debtSummary.totalOutstanding, { currency, locale, privacy })}</span>
                  </div>
                  <div className="h-4 rounded-full bg-elevated overflow-hidden">
                    <div className="h-full bg-overdue rounded-full" style={{ width: `${(D(debtSummary.totalOutstanding).toNumber() / maxSide) * 100}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
