import React, { useMemo, useState } from 'react';
import { Camera, Eye, EyeOff, Printer, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  buildDueItems,
  calculateDebtSummary,
  calculateMonthlyCashFlow,
  getTotalBankBalance,
} from '../lib/finance/engine';
import { dueDateForMonth, formatFullMonthYear, formatMonthYear, monthKey, shiftMonthKey } from '../lib/dates';
import { addMoney, D, formatMoney, subMoney } from '../lib/finance/money';

/**
 * Monthly Report + Clean Screenshot View
 * Designed specifically for taking crystal-clear screenshots with zero personal identifiers,
 * repeated period/currency headers, actual vs estimate labels, and privacy toggle.
 */
export const MonthlyReportView: React.FC = () => {
  const { data, today, updateSettings } = useFinance();
  const [ym, setYm] = useState(() => monthKey(today));
  const [screenshotMode, setScreenshotMode] = useState(false);

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const cf = useMemo(() => calculateMonthlyCashFlow(data, ym), [data, ym]);
  const prevCf = useMemo(() => calculateMonthlyCashFlow(data, shiftMonthKey(ym, -1)), [data, ym]);
  const debt = useMemo(() => calculateDebtSummary(data, today), [data, today]);
  const bankTotal = useMemo(() => getTotalBankBalance(data.accounts), [data.accounts]);
  const nextYm = shiftMonthKey(ym, 1);
  const nextDues = useMemo(
    () => buildDueItems(data, `${nextYm}-01`, dueDateForMonth(nextYm, 31), today),
    [data, nextYm, today]
  );
  const nextTotal = addMoney(...nextDues.map((d) => d.expectedAmount));

  const expDelta = subMoney(cf.expenses, prevCf.expenses);
  const netWorth = subMoney(bankTotal, debt.totalOutstanding);

  const reportBody = (
    <article
      className={`mx-auto bg-surface border border-line rounded-panel p-6 sm:p-10 space-y-8 ${
        screenshotMode ? 'max-w-[920px] shadow-none' : 'max-w-[800px]'
      }`}
    >
      {/* Report Header — repeats reporting period, currency & data freshness */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-water">
            Personal Finance OS · Monthly Summary
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">
            {formatFullMonthYear(ym)}
          </h1>
          <p className="text-xs text-muted mt-1">
            Currency: {currency} ({locale}) · Data as of {today} · No account numbers shown
          </p>
        </div>
        <div className="text-right">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Net position</span>
          <span className={`font-display text-2xl sm:text-3xl font-bold tabular-nums ${D(netWorth).isNegative() ? 'text-overdue' : 'text-paid'}`}>
            {formatMoney(netWorth, { currency, locale, privacy })}
          </span>
          <span className="block text-[10px] text-muted mt-0.5">Actual recorded balances</span>
        </div>
      </header>

      {/* Core Snapshot */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-5">
        <div>
          <span className="block text-xs text-muted">Bank &amp; cash</span>
          <span className="font-display text-xl sm:text-2xl font-bold text-ink tabular-nums">
            {formatMoney(bankTotal, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Total debt</span>
          <span className="font-display text-xl sm:text-2xl font-bold text-ink tabular-nums">
            {formatMoney(debt.totalOutstanding, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Monthly EMIs</span>
          <span className="font-display text-xl sm:text-2xl font-bold text-water tabular-nums">
            {formatMoney(debt.monthlyEmiTotal, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Est. debt-free</span>
          <span className="font-display text-xl sm:text-2xl font-bold text-ink whitespace-nowrap">
            {debt.debtFreeDate ? `≈ ${formatMonthYear(debt.debtFreeDate)}` : 'Not entered'}
          </span>
        </div>
      </section>

      {/* Cash Flow Section */}
      <section className="border-t border-line pt-6 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold text-ink">Income, spending &amp; debt paid</h2>
          <span className="text-[11px] text-muted">Actual · {formatFullMonthYear(ym)}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-panel bg-elevated/60 border border-line tabular-nums">
          <div>
            <span className="block text-[11px] text-muted">Income</span>
            <span className="font-semibold text-paid text-lg">{formatMoney(cf.income, { currency, locale, privacy })}</span>
          </div>
          <div>
            <span className="block text-[11px] text-muted">Expenses</span>
            <span className="font-semibold text-ink text-lg">{formatMoney(cf.expenses, { currency, locale, privacy })}</span>
            {D(prevCf.expenses).gt(0) && (
              <span className="block text-[10px] text-muted">
                {D(expDelta).gte(0) ? '+' : '−'}
                {formatMoney(D(expDelta).abs(), { currency, locale, privacy })} vs prev mo
              </span>
            )}
          </div>
          <div>
            <span className="block text-[11px] text-muted">Paid to debt</span>
            <span className="font-semibold text-water text-lg">{formatMoney(cf.debtPaid, { currency, locale, privacy })}</span>
          </div>
          <div>
            <span className="block text-[11px] text-muted">Net cash flow</span>
            <span className={`font-semibold text-lg ${D(cf.netCashFlow).isNegative() ? 'text-overdue' : 'text-paid'}`}>
              {formatMoney(cf.netCashFlow, { currency, locale, privacy, signed: true })}
            </span>
          </div>
        </div>
      </section>

      {/* Debt by Lender */}
      {debt.lenderBreakdown.length > 0 && (
        <section className="border-t border-line pt-6 space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-bold text-ink">Debt breakdown by lender</h2>
            <span className="text-[11px] text-muted">Actual recorded outstanding</span>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-line tabular-nums">
              {debt.lenderBreakdown.map((l) => (
                <tr key={l.lender}>
                  <td className="py-2 font-medium text-ink">{l.lender}</td>
                  <td className="py-2 text-right text-muted">{l.sharePercent}%</td>
                  <td className="py-2 text-right font-semibold text-ink">{formatMoney(l.amount, { currency, locale, privacy })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Upcoming Next Month Obligations */}
      <section className="border-t border-line pt-6 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold text-ink">
            Upcoming in {formatFullMonthYear(nextYm)} (Forecast)
          </h2>
          <span className="font-display font-bold text-water tabular-nums">
            ≈ {formatMoney(nextTotal, { currency, locale, privacy })}
          </span>
        </div>
        {nextDues.length === 0 ? (
          <p className="text-xs text-muted">No scheduled obligations in {formatFullMonthYear(nextYm)}.</p>
        ) : (
          <div className="divide-y divide-line text-sm tabular-nums">
            {nextDues.map((d) => (
              <div key={d.id} className="flex justify-between py-2">
                <span className="text-ink">
                  {d.dueDate} · <strong>{d.name}</strong>
                </span>
                <span className="font-medium text-ink">{formatMoney(d.expectedAmount, { currency, locale, privacy })}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="border-t border-line pt-4 flex flex-wrap justify-between gap-2 text-[10px] text-muted">
        <span>Self-contained deterministic report · Personal Finance OS</span>
        <span>All amounts manually recorded — not lender-verified</span>
      </footer>
    </article>
  );

  if (screenshotMode) {
    return (
      <div className="fixed inset-0 z-50 bg-canvas overflow-y-auto p-4 sm:p-8">
        <div className="max-w-[920px] mx-auto mb-4 flex items-center justify-between no-print">
          <span className="text-xs font-semibold text-muted">Screenshot View — Chrome hidden, identifiers stripped</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateSettings({ privacyMode: !privacy })}
              className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5"
            >
              {privacy ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {privacy ? 'Show values' : 'Mask values'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-ctrl bg-water text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={() => setScreenshotMode(false)}
              className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
        </div>
        {reportBody}
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <select
          value={ym}
          onChange={(e) => setYm(e.target.value)}
          className="h-10 px-3 rounded-ctrl border border-line bg-surface text-sm font-medium text-ink"
        >
          {Array.from({ length: 6 }).map((_, i) => {
            const k = shiftMonthKey(monthKey(today), -i);
            return <option key={k} value={k}>{formatFullMonthYear(k)}</option>;
          })}
        </select>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateSettings({ privacyMode: !privacy })}
            className="h-10 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5"
          >
            {privacy ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Privacy mask
          </button>
          <button
            type="button"
            onClick={() => setScreenshotMode(true)}
            className="h-10 px-3.5 rounded-ctrl bg-deep text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            Screenshot view
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {reportBody}
    </div>
  );
};
