import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { calculateMonthlyCashFlow } from '../lib/finance/engine';
import { formatFullMonthYear, formatShortDate, monthKey, shiftMonthKey } from '../lib/dates';
import { D, formatMoney } from '../lib/finance/money';
import { StatusChip } from '../components/ui/Primitives';

export const CashFlowView: React.FC = () => {
  const { data, today, openAddModal, deleteTransaction, toggleRecurringConfirmed } = useFinance();
  const [ym, setYm] = useState(() => monthKey(today));
  const [sub, setSub] = useState<'ledger' | 'recurring'>('ledger');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;
  const cf = useMemo(() => calculateMonthlyCashFlow(data, ym), [data, ym]);

  const txns = useMemo(() => {
    return data.transactions
      .filter((t) => monthKey(t.date) === ym)
      .filter((t) => {
        if (typeFilter === 'all') return true;
        if (typeFilter === 'expense') return t.type === 'expense' || t.type === 'cc_purchase';
        return t.type === typeFilter;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.transactions, ym, typeFilter]);

  const maxBar = Math.max(1, D(cf.income).toNumber(), D(cf.expenses).plus(D(cf.debtPaid)).toNumber());

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-ctrl border border-line bg-surface p-1">
          <button type="button" onClick={() => setYm((m) => shiftMonthKey(m, -1))} className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-elevated text-muted">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-display font-semibold text-sm text-ink px-3 min-w-[130px] text-center">
            {formatFullMonthYear(ym)}
          </span>
          <button type="button" onClick={() => setYm((m) => shiftMonthKey(m, 1))} className="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-elevated text-muted">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-ctrl border border-line bg-surface p-1">
            <button type="button" onClick={() => setSub('ledger')} className={`px-3 h-8 rounded-[6px] text-xs font-semibold ${sub === 'ledger' ? 'bg-water text-white' : 'text-muted'}`}>
              Transactions
            </button>
            <button type="button" onClick={() => setSub('recurring')} className={`px-3 h-8 rounded-[6px] text-xs font-semibold ${sub === 'recurring' ? 'bg-water text-white' : 'text-muted'}`}>
              Recurring ({data.recurring.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => openAddModal(sub === 'recurring' ? 'recurring' : 'transaction')}
            className="h-10 px-3.5 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
          >
            ＋ Quick add
          </button>
        </div>
      </div>

      {/* Month summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-line">
        <div>
          <span className="block text-xs text-muted">Income</span>
          <span className="font-display text-2xl font-bold text-paid tabular-nums">
            {formatMoney(cf.income, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Expenses (incl. card spend)</span>
          <span className="font-display text-2xl font-bold text-ink tabular-nums">
            {formatMoney(cf.expenses, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Debt settlements</span>
          <span className="font-display text-2xl font-bold text-water tabular-nums">
            {formatMoney(cf.debtPaid, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Net cash flow</span>
          <span className={`font-display text-2xl font-bold tabular-nums ${D(cf.netCashFlow).isNegative() ? 'text-overdue' : 'text-paid'}`}>
            {formatMoney(cf.netCashFlow, { currency, locale, privacy, signed: true })}
          </span>
        </div>
      </div>

      {sub === 'ledger' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            {/* In vs Out bar visual */}
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-ink">In vs out</h3>
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-muted">Income</span>
                    <span className="font-semibold text-paid tabular-nums">{formatMoney(cf.income, { currency, locale, privacy })}</span>
                  </div>
                  <div className="h-3 rounded-full bg-elevated overflow-hidden">
                    <div className="h-full bg-paid rounded-full" style={{ width: `${(D(cf.income).toNumber() / maxBar) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-muted">Expenses + Debt paid</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {formatMoney(D(cf.expenses).plus(D(cf.debtPaid)), { currency, locale, privacy })}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-elevated overflow-hidden flex">
                    <div className="h-full bg-ink/80" style={{ width: `${(D(cf.expenses).toNumber() / maxBar) * 100}%` }} />
                    <div className="h-full bg-water" style={{ width: `${(D(cf.debtPaid).toNumber() / maxBar) * 100}%` }} />
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-muted">
                Internal transfers are excluded. Card purchases count once as expenses; bill payments count as debt settlements.
              </p>
            </div>

            {cf.categoryBreakdown.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="font-display text-base font-bold text-ink">Spending by category</h3>
                {cf.categoryBreakdown.map((c) => (
                  <div key={c.category}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-ink">{c.category}</span>
                      <span className="text-muted tabular-nums">
                        {formatMoney(c.amount, { currency, locale, privacy })} · {c.percent}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-elevated overflow-hidden">
                      <div className="h-full bg-water rounded-full" style={{ width: `${c.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <h3 className="font-display text-base font-bold text-ink">Transactions</h3>
              <div className="flex gap-1 text-xs">
                {(['all', 'income', 'expense', 'transfer'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTypeFilter(f)}
                    className={`px-2.5 py-1 rounded-ctrl capitalize font-medium ${typeFilter === f ? 'bg-water-soft text-water' : 'text-muted hover:text-ink'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {txns.length === 0 ? (
              <div className="py-10 text-center border-t border-line">
                <p className="text-sm text-muted">No matching transactions in {formatFullMonthYear(ym)}.</p>
                {typeFilter !== 'all' && (
                  <button type="button" onClick={() => setTypeFilter('all')} className="mt-2 text-xs text-water underline">
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="border-t border-line">
                {txns.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-3 border-b border-line text-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-ink truncate">{t.description || t.category}</span>
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-elevated text-muted">
                          {t.type === 'cc_purchase' ? 'Card spend' : t.type === 'transfer' ? 'Transfer (excl.)' : t.category}
                        </span>
                      </div>
                      <span className="text-xs text-muted">{formatShortDate(t.date)} · {t.time}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className={`font-semibold tabular-nums ${t.type === 'income' ? 'text-paid' : t.type === 'transfer' ? 'text-muted' : 'text-ink'}`}>
                        {t.type === 'income' ? '+' : t.type === 'transfer' ? '' : '−'}
                        {formatMoney(t.amount, { currency: t.currency, locale, privacy })}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteTransaction(t.id)}
                        className="p-1.5 text-muted hover:text-overdue rounded"
                        aria-label="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="border-t border-line">
          {data.recurring.length === 0 ? (
            <p className="text-sm text-muted py-10 text-center">No recurring schedules yet.</p>
          ) : (
            data.recurring.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 py-4 border-b border-line">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-semibold text-base text-ink">{r.name}</span>
                    <StatusChip
                      status={r.confirmed ? (r.kind === 'income' ? 'paid' : 'active') : 'unconfirmed'}
                      label={r.confirmed ? 'Confirmed' : 'Unconfirmed'}
                    />
                  </div>
                  <p className="text-xs text-muted mt-0.5 capitalize">
                    {r.kind} · Day {r.dayOfMonth} each month · {r.category}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`font-display text-lg font-bold tabular-nums ${r.kind === 'income' ? 'text-paid' : 'text-ink'}`}>
                    {formatMoney(r.amount, { currency: r.currency, locale, privacy })}
                  </span>
                  <button
                    type="button"
                    onClick={() => openAddModal('recurring', r.id)}
                    className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-medium text-ink hover:bg-elevated"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleRecurringConfirmed(r.id)}
                    className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-medium text-muted hover:text-ink hover:bg-elevated"
                  >
                    {r.confirmed ? 'Unconfirm' : 'Confirm'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
