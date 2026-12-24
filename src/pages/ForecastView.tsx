import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { buildForecast, calculateRunway } from '../lib/finance/engine';
import { formatMonthYear } from '../lib/dates';
import { CURRENCY_SYMBOL, D, formatMoney } from '../lib/finance/money';
import { Waterline } from '../components/charts/Waterline';
import { AmountInput } from '../components/ui/Primitives';

export const ForecastView: React.FC = () => {
  const { data, today, setOverlay } = useFinance();
  const [horizon, setHorizon] = useState<1 | 3 | 6 | 12>(6);
  const [disabledIds, setDisabledIds] = useState<Set<string>>(() => new Set());
  const [incomeDelta, setIncomeDelta] = useState('');
  const [oneTimeHit, setOneTimeHit] = useState('');

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const enabledRecurring = useMemo(() => {
    const s = new Set<string>();
    for (const r of data.recurring) {
      if (r.active && !disabledIds.has(r.id)) s.add(r.id);
    }
    return s;
  }, [data.recurring, disabledIds]);

  const runway = useMemo(
    () => calculateRunway(data, today, Math.min(90, horizon * 30), { enabledRecurringIds: enabledRecurring }),
    [data, today, horizon, enabledRecurring]
  );

  const rows = useMemo(
    () => buildForecast(data, today, horizon, enabledRecurring, incomeDelta || '0', oneTimeHit || '0'),
    [data, today, horizon, enabledRecurring, incomeDelta, oneTimeHit]
  );

  const toggleAssumed = (id: string) => {
    setDisabledIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-water">Deterministic forecast</span>
          <h2 className="font-display text-2xl font-bold text-ink">
            Cash &amp; obligations ahead ({horizon} month{horizon > 1 ? 's' : ''})
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-ctrl border border-line bg-surface p-1">
            {([1, 3, 6, 12] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                className={`px-3 h-8 rounded-[6px] text-xs font-semibold ${horizon === h ? 'bg-water text-white' : 'text-muted hover:text-ink'}`}
              >
                {h}M
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOverlay({ type: 'what_if' })}
            className="h-10 px-3.5 rounded-ctrl border border-scenario/40 bg-scenario-soft text-scenario text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Debt scenario
          </button>
        </div>
      </div>

      {/* Forecast Waterline */}
      <Waterline runway={runway} currency={currency} locale={locale} privacy={privacy} height={240} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Month-by-month table (8 col) */}
        <div className="lg:col-span-8 overflow-x-auto rounded-panel border border-line bg-surface">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-line bg-elevated/60 text-muted text-[11px] uppercase tracking-wider text-left">
                <th className="p-3">Month</th>
                <th className="p-3 text-right">Opening</th>
                <th className="p-3 text-right">Income</th>
                <th className="p-3 text-right">Debt dues</th>
                <th className="p-3 text-right">Bills</th>
                <th className="p-3 text-right">≈ Closing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {rows.map((r) => (
                <tr key={r.ym} className={r.isShortfall ? 'bg-overdue-soft/50' : ''}>
                  <td className="p-3 font-medium text-ink">{formatMonthYear(r.ym)}</td>
                  <td className="p-3 text-right text-muted">{formatMoney(r.openingBalance, { currency, locale, privacy })}</td>
                  <td className="p-3 text-right text-paid">{formatMoney(r.income, { currency, locale, privacy })}</td>
                  <td className="p-3 text-right">{formatMoney(r.dues, { currency, locale, privacy })}</td>
                  <td className="p-3 text-right text-muted">{formatMoney(r.otherExpenses, { currency, locale, privacy })}</td>
                  <td className={`p-3 text-right font-bold ${r.isShortfall ? 'text-overdue' : 'text-ink'}`}>
                    ≈ {formatMoney(r.closingBalance, { currency, locale, privacy })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Switchable Assumptions & Stress Tests (4 col) */}
        <div className="lg:col-span-4 space-y-4 p-4 rounded-panel border border-line bg-surface">
          <div>
            <h3 className="font-display text-sm font-bold text-ink">Assumptions (toggle live)</h3>
            <p className="text-[11px] text-muted mt-0.5">Never alters real records.</p>
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            {data.recurring.length === 0 ? (
              <p className="text-xs text-muted">No recurring schedules added yet.</p>
            ) : (
              data.recurring.map((rec) => {
                const checked = !disabledIds.has(rec.id);
                return (
                  <label key={rec.id} className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                    <span className="flex items-center gap-2 text-ink">
                      <input type="checkbox" checked={checked} onChange={() => toggleAssumed(rec.id)} className="rounded" />
                      <span>{rec.name}</span>
                    </span>
                    <span className={`tabular-nums font-medium ${rec.kind === 'income' ? 'text-paid' : 'text-muted'}`}>
                      {rec.kind === 'income' ? '+' : '−'}
                      {formatMoney(rec.amount, { currency, locale, privacy, compact: true })}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="border-t border-line pt-3 space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-scenario mb-1">Test extra monthly income (what-if)</label>
              <AmountInput value={incomeDelta} onChange={setIncomeDelta} currencySymbol={CURRENCY_SYMBOL[currency]} placeholder="0" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-scenario mb-1">Test one-time expense this month</label>
              <AmountInput value={oneTimeHit} onChange={setOneTimeHit} currencySymbol={CURRENCY_SYMBOL[currency]} placeholder="0" />
            </div>
          </div>

          {rows.some((r) => r.isShortfall) && (
            <div className="p-3 rounded-ctrl bg-overdue-soft border border-overdue/30 text-xs text-overdue font-medium">
              Projected shortfall flagged in {rows.filter((r) => r.isShortfall).map((r) => formatMonthYear(r.ym)).join(', ')}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
