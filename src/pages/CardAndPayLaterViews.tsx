import React, { useMemo } from 'react';
import { ArrowLeft, Edit3, Plus } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCreditCardMetrics } from '../lib/finance/engine';
import { formatDateWithYear, formatShortDate } from '../lib/dates';
import { D, formatMoney } from '../lib/finance/money';
import { MoneyText } from '../components/ui/MoneyText';
import { StatusChip } from '../components/ui/Primitives';

/**
 * Credit Card Detail: strictly separates all 4 figures:
 * 1. Total outstanding balance
 * 2. Statement balance
 * 3. Minimum due (remaining)
 * 4. Statement remaining
 */
export const CreditCardDetailView: React.FC<{ cardId: string }> = ({ cardId }) => {
  const { data, setOverlay, openRecordPayment, openAddModal } = useFinance();
  const card = data.creditCards.find((c) => c.id === cardId);

  const metrics = useMemo(
    () => (card ? getCreditCardMetrics(card, data.statements, data.payments) : null),
    [card, data.statements, data.payments]
  );

  const cardStatements = useMemo(
    () => data.statements.filter((s) => s.cardId === cardId).sort((a, b) => b.statementDate.localeCompare(a.statementDate)),
    [data.statements, cardId]
  );

  if (!card || !metrics) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-muted">Card not found.</p>
        <button type="button" onClick={() => setOverlay(null)} className="mt-3 text-sm text-water underline">
          Back
        </button>
      </div>
    );
  }

  const currency = card.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const stmtVal = D(metrics.statementBalance);
  const paidPct = stmtVal.gt(0) ? Math.min(100, D(metrics.paidAgainstStatement).div(stmtVal).mul(100).toNumber()) : 0;
  const minMarkerPct = stmtVal.gt(0) && metrics.minimumDue
    ? Math.min(98, Math.max(4, D(metrics.minimumDue).div(stmtVal).mul(100).toNumber()))
    : 0;

  return (
    <div className="space-y-6 pb-10">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">{card.bankName} · Credit card</span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">{card.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddModal('credit_card', card.id)}
            className="h-10 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:bg-elevated"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit card
          </button>
          <button
            type="button"
            onClick={() => openAddModal('statement', card.id)}
            className="h-10 px-3.5 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:bg-elevated"
          >
            <Plus className="w-3.5 h-3.5" /> Add statement
          </button>
          <button
            type="button"
            onClick={() => openRecordPayment({ liabilityKind: 'credit_card', liabilityId: card.id })}
            className="h-10 px-4 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
          >
            Record payment
          </button>
        </div>
      </div>

      {/* 4 strictly separated figures */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 py-4 border-b border-line">
        <div>
          <span className="block text-xs text-muted">1. Total outstanding</span>
          <span className="font-display text-2xl sm:text-3xl font-bold text-ink tabular-nums">
            <MoneyText value={metrics.totalOutstanding} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">2. Statement balance</span>
          <span className="font-display text-2xl sm:text-3xl font-bold text-ink tabular-nums">
            <MoneyText value={metrics.statementBalance} currency={currency} locale={locale} privacy={privacy} onAddUnknown={() => openAddModal('statement', card.id)} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">3. Minimum due (remaining)</span>
          <span className={`font-display text-2xl sm:text-3xl font-bold tabular-nums ${metrics.isMinimumSatisfied ? 'text-paid' : 'text-sun-ink'}`}>
            <MoneyText value={metrics.minimumDueRemaining} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">4. Statement remaining</span>
          <span className={`font-display text-2xl sm:text-3xl font-bold tabular-nums ${metrics.isStatementCleared ? 'text-paid' : 'text-water'}`}>
            <MoneyText value={metrics.statementRemaining} currency={currency} locale={locale} privacy={privacy} />
          </span>
        </div>
      </div>

      {/* Paid vs statement progress bar with minimum marker */}
      {stmtVal.gt(0) && (
        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span className="font-semibold text-ink">
              Paid {formatMoney(metrics.paidAgainstStatement, { currency, locale, privacy })} of {formatMoney(metrics.statementBalance, { currency, locale, privacy })}
            </span>
            {card.nextDueDate && <span className="text-muted">Due {formatDateWithYear(card.nextDueDate)}</span>}
          </div>
          <div className="relative h-5 rounded-full bg-elevated border border-line overflow-visible">
            <div className="h-full bg-paid rounded-full transition-all" style={{ width: `${paidPct}%` }} />
            {minMarkerPct > 0 && (
              <div
                className="absolute -top-1 -bottom-1 w-0.5 bg-sun-ink"
                style={{ left: `${minMarkerPct}%` }}
                title={`Minimum due: ${formatMoney(metrics.minimumDue, { currency, locale, privacy })}`}
              />
            )}
          </div>
          {metrics.minimumDue && (
            <p className="text-[11px] text-muted">
              Amber marker shows minimum amount due ({formatMoney(metrics.minimumDue, { currency, locale, privacy })}).
            </p>
          )}
        </div>
      )}

      {/* Statement history */}
      <section>
        <h3 className="font-display text-base font-bold text-ink mb-3">Statements</h3>
        {cardStatements.length === 0 ? (
          <p className="text-xs text-muted">No statements entered yet.</p>
        ) : (
          <div className="border-t border-line">
            {cardStatements.map((s) => {
              const sPayments = data.payments.filter((p) => !p.isVoided && p.liabilityKind === 'credit_card' && p.liabilityId === card.id && (p.statementId === s.id || (!p.statementId && p.paymentDate >= s.statementDate)));
              const sPaid = sPayments.reduce((acc, p) => acc.plus(D(p.amount)), D(0));
              const cleared = sPaid.gte(D(s.statementBalance).minus('0.01'));
              return (
                <div key={s.id} className="py-4 border-b border-line space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-semibold text-base text-ink">{s.periodLabel}</span>
                      <StatusChip status={cleared ? 'paid' : 'upcoming'} label={cleared ? 'Cleared' : `Due ${formatShortDate(s.dueDate)}`} />
                    </div>
                    <span className="font-semibold tabular-nums text-ink">
                      {formatMoney(s.statementBalance, { currency, locale, privacy })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 text-xs text-muted tabular-nums">
                    <span>Statement date: {formatShortDate(s.statementDate)}</span>
                    <span>Min due: {formatMoney(s.minimumDue, { currency, locale, privacy })}</span>
                    <span>Paid: {formatMoney(sPaid, { currency, locale, privacy })}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export const PayLaterDetailView: React.FC<{ payLaterId: string }> = ({ payLaterId }) => {
  const { data, setOverlay, openRecordPayment } = useFinance();
  const pl = data.payLater.find((x) => x.id === payLaterId);

  if (!pl) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-muted">Pay later account not found.</p>
        <button type="button" onClick={() => setOverlay(null)} className="mt-3 text-sm text-water underline">
          Back
        </button>
      </div>
    );
  }

  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;
  const remainingCount = pl.instalments.filter((i) => i.status !== 'paid').length;

  return (
    <div className="space-y-6 pb-10">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Pay later</span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">{pl.provider}</h1>
          <p className="font-display text-3xl font-bold text-water tabular-nums mt-2">
            {formatMoney(pl.totalOutstanding, { currency: pl.currency, locale, privacy })}
          </p>
          <p className="text-xs text-muted mt-1">{remainingCount} instalment{remainingCount !== 1 ? 's' : ''} remaining</p>
        </div>
        <button
          type="button"
          onClick={() => openRecordPayment({ liabilityKind: 'pay_later', liabilityId: pl.id })}
          className="h-10 px-4 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
        >
          Record payment
        </button>
      </div>

      {/* Instalment timeline (paid solid, coming outlined) */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-bold text-ink">Instalment timeline</h3>
        <div className="space-y-3">
          {pl.instalments.map((inst) => (
            <div key={inst.id} className="flex items-center gap-4">
              <span
                className={`w-4 h-4 rounded-full shrink-0 border-2 ${
                  inst.status === 'paid' ? 'bg-paid border-paid' : inst.status === 'overdue' ? 'bg-overdue-soft border-overdue' : 'bg-surface border-water'
                }`}
              />
              <div className="flex-1 flex items-center justify-between gap-3 py-3 border-b border-line">
                <div>
                  <span className="font-medium text-sm text-ink">
                    #{inst.number} {inst.label || 'Instalment'}
                  </span>
                  <p className="text-xs text-muted">{formatDateWithYear(inst.dueDate)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusChip status={inst.status} />
                  <span className="font-semibold tabular-nums text-ink text-sm">
                    {formatMoney(inst.amount, { currency: pl.currency, locale, privacy })}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
