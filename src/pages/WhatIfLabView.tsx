import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookmarkPlus, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { buildMeltSeries, projectLoan } from '../lib/finance/engine';
import { formatMonthYear } from '../lib/dates';
import { CURRENCY_SYMBOL, D, formatMoney } from '../lib/finance/money';
import { MeltChart } from '../components/charts/MeltChart';
import { AmountInput } from '../components/ui/Primitives';

/**
 * What-If Scenario Lab (never modifies real records).
 * Truth Grammar: dotted violet curves & values labelled "Scenario, not saved to records".
 */
export const WhatIfLabView: React.FC<{ initialLoanId?: string }> = ({ initialLoanId }) => {
  const { data, today, setOverlay, saveScenario, deleteScenario } = useFinance();
  const activeLoans = data.loans.filter((l) => l.status === 'active');

  const [loanId, setLoanId] = useState(initialLoanId || '');
  const [oneTimeExtra, setOneTimeExtra] = useState('25000');
  const [monthlyExtra, setMonthlyExtra] = useState('5000');
  const [newEmi, setNewEmi] = useState('');
  const [mode, setMode] = useState<'reduce_tenure' | 'reduce_emi'>('reduce_tenure');
  const [scenarioName, setScenarioName] = useState('');

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const baseMelt = useMemo(
    () => buildMeltSeries(data.loans, data.payments, today, undefined, 48),
    [data.loans, data.payments, today]
  );

  const scnMelt = useMemo(
    () =>
      buildMeltSeries(
        data.loans,
        data.payments,
        today,
        {
          loanId: loanId || undefined,
          oneTimeExtra,
          oneTimeDate: today,
          monthlyExtra,
          newEmi: newEmi || undefined,
          mode,
        },
        48
      ),
    [data.loans, data.payments, today, loanId, oneTimeExtra, monthlyExtra, newEmi, mode]
  );

  const selectedLoan = activeLoans.find((l) => l.id === loanId);
  const singleBase = selectedLoan ? projectLoan(selectedLoan, data.payments, today) : null;
  const singleScn = selectedLoan
    ? projectLoan(selectedLoan, data.payments, today, {
        oneTimeExtra,
        oneTimeDate: today,
        monthlyExtra,
        newEmi: newEmi || undefined,
        mode,
      })
    : null;

  const interestSaved = Math.max(0, D(baseMelt.totalInterest).minus(D(scnMelt.totalInterest)).toNumber());
  const monthsSaved =
    singleBase?.remainingMonths && singleScn?.remainingMonths
      ? Math.max(0, singleBase.remainingMonths - singleScn.remainingMonths)
      : Math.max(
          0,
          baseMelt.months.findIndex((m) => D(m.total).lte(0)) - scnMelt.months.findIndex((m) => D(m.total).lte(0))
        );

  return (
    <div className="space-y-6 pb-10">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="border-b border-line pb-4">
        <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-scenario-soft text-scenario border border-dotted border-scenario mb-2">
          Scenario · does not modify real records
        </span>
        <h1 className="font-display text-3xl font-bold text-ink">What-if scenario lab</h1>
        <p className="text-sm text-muted mt-1">
          Test extra payments or a higher EMI and see how fast your debt melts down.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls (4 col) */}
        <div className="lg:col-span-4 space-y-4 p-4 rounded-panel border border-line bg-surface">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Apply to</label>
            <select value={loanId} onChange={(e) => setLoanId(e.target.value)} className="w-full h-10 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
              <option value="">All active loans</option>
              {activeLoans.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.lender})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">One-time extra payment</label>
            <AmountInput value={oneTimeExtra} onChange={setOneTimeExtra} currencySymbol={CURRENCY_SYMBOL[currency]} />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Extra monthly payment</label>
            <AmountInput value={monthlyExtra} onChange={setMonthlyExtra} currencySymbol={CURRENCY_SYMBOL[currency]} />
          </div>
          {loanId && (
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Or test a new EMI</label>
              <AmountInput value={newEmi} onChange={setNewEmi} currencySymbol={CURRENCY_SYMBOL[currency]} placeholder="Keep current" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-elevated rounded-ctrl border border-line">
            <button type="button" onClick={() => setMode('reduce_tenure')} className={`py-2 rounded-[6px] text-xs font-semibold ${mode === 'reduce_tenure' ? 'bg-surface text-ink border border-line' : 'text-muted'}`}>
              Reduce tenure
            </button>
            <button type="button" onClick={() => setMode('reduce_emi')} className={`py-2 rounded-[6px] text-xs font-semibold ${mode === 'reduce_emi' ? 'bg-surface text-ink border border-line' : 'text-muted'}`}>
              Reduce EMI
            </button>
          </div>

          <div className="border-t border-line pt-3 space-y-2">
            <input
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Name this scenario to save..."
              className="w-full h-10 px-3 rounded-ctrl border border-line bg-surface text-xs text-ink"
            />
            <button
              type="button"
              onClick={() => {
                saveScenario({
                  name: scenarioName.trim() || `+₹${monthlyExtra || 0}/mo extra`,
                  loanId: loanId || undefined,
                  oneTimeExtra: oneTimeExtra || '0',
                  oneTimeDate: today,
                  monthlyExtra: monthlyExtra || '0',
                  newEmi: newEmi || undefined,
                  mode,
                });
                setScenarioName('');
              }}
              className="w-full h-10 rounded-ctrl bg-scenario text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <BookmarkPlus className="w-4 h-4" />
              Save scenario
            </button>
          </div>
        </div>

        {/* Results (8 col) */}
        <div className="lg:col-span-8 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-line">
            <div>
              <span className="block text-xs text-muted">Current payoff</span>
              <span className="font-display text-xl font-bold text-ink">
                ≈ {(singleBase?.expectedClosureDate || baseMelt.closureDate) ? formatMonthYear((singleBase?.expectedClosureDate || baseMelt.closureDate)!) : '—'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-scenario">Scenario payoff</span>
              <span className="font-display text-xl font-bold text-scenario">
                ≈ {(singleScn?.expectedClosureDate || scnMelt.closureDate) ? formatMonthYear((singleScn?.expectedClosureDate || scnMelt.closureDate)!) : '—'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted">Months saved</span>
              <span className="font-display text-xl font-bold text-paid tabular-nums">
                {monthsSaved > 0 ? `${monthsSaved} mo` : '0 mo'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted">≈ Interest saved</span>
              <span className="font-display text-xl font-bold text-paid tabular-nums">
                ≈ {formatMoney(interestSaved, { currency, locale, privacy })}
              </span>
            </div>
          </div>

          <MeltChart
            baseMonths={baseMelt.months}
            scenarioMonths={scnMelt.months}
            loans={data.loans}
            currency={currency}
            locale={locale}
            privacy={privacy}
            height={260}
          />

          {/* Saved Scenarios (compare up to 3) */}
          {data.scenarios.length > 0 && (
            <section>
              <h3 className="font-display text-sm font-bold text-ink mb-2">Saved scenarios</h3>
              <div className="space-y-2">
                {data.scenarios.slice(0, 3).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-panel border border-line bg-surface text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLoanId(s.loanId || '');
                        setOneTimeExtra(s.oneTimeExtra);
                        setMonthlyExtra(s.monthlyExtra);
                        setNewEmi(s.newEmi || '');
                        setMode(s.mode);
                      }}
                      className="text-left flex-1"
                    >
                      <span className="font-semibold text-scenario block">{s.name}</span>
                      <span className="text-muted tabular-nums">
                        One-time {formatMoney(s.oneTimeExtra, { currency, locale, privacy })} · Monthly +{formatMoney(s.monthlyExtra, { currency, locale, privacy })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteScenario(s.id)}
                      className="p-1.5 text-muted hover:text-overdue"
                      aria-label="Delete scenario"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
