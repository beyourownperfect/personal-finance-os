import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Edit3, Sparkles } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { projectLoan } from '../lib/finance/engine';
import { formatDateWithYear, formatMonthYear, formatShortDate, formatTime12 } from '../lib/dates';
import { CURRENCY_SYMBOL, D, formatMoney } from '../lib/finance/money';
import { AmountInput, ProgressRing, Sheet, StatusChip } from '../components/ui/Primitives';
import { MoneyText } from '../components/ui/MoneyText';

/**
 * Loan Detail view with Repayment Ring, SIGNATURE Instalment Tiles (one tile per EMI),
 * Schedule, Payment History, What-If shortcut, Documents, and Close Loan celebration!
 */
export const LoanDetailView: React.FC<{ loanId: string }> = ({ loanId }) => {
  const {
    data,
    today,
    setOverlay,
    openRecordPayment,
    openAddModal,
    closeLoan,
    voidPayment,
  } = useFinance();

  const [tab, setTab] = useState<'schedule' | 'history' | 'docs'>('schedule');
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeDate, setCloseDate] = useState(today);
  const [finalAmt, setFinalAmt] = useState('');
  const [justClosed, setJustClosed] = useState(false);

  const loan = data.loans.find((l) => l.id === loanId);
  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const proj = useMemo(
    () => (loan ? projectLoan(loan, data.payments, today) : null),
    [loan, data.payments, today]
  );

  const loanPayments = useMemo(
    () =>
      data.payments
        .filter((p) => p.liabilityKind === 'loan' && p.liabilityId === loanId)
        .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)),
    [data.payments, loanId]
  );

  const docs = useMemo(
    () => data.documents.filter((d) => d.linkedKind === 'loan' && d.linkedId === loanId),
    [data.documents, loanId]
  );

  if (!loan || !proj) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-muted">Loan not found.</p>
        <button type="button" onClick={() => setOverlay(null)} className="mt-3 text-sm text-water underline">
          Back
        </button>
      </div>
    );
  }

  const repaidPct =
    loan.status === 'closed'
      ? 100
      : loan.originalPrincipal && D(loan.originalPrincipal).gt(0) && loan.currentOutstanding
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

  const totalPaid = loanPayments
    .filter((p) => !p.isVoided && p.status !== 'failed')
    .reduce((acc, p) => acc.plus(D(p.amount)), D(0));

  // Build Instalment Tiles (prefer explicit remainingInstalments so 0-rate fallback never fakes paid EMIs)
  const remainingCount = loan.status === 'closed' ? 0 : (loan.remainingInstalments ?? proj.remainingMonths ?? 0);
  const totalTiles = loan.totalTenureMonths || remainingCount;
  const paidTiles = loan.status === 'closed' ? totalTiles : Math.max(0, totalTiles - remainingCount);

  return (
    <div className="space-y-6 pb-20 sm:pb-10">
      <button
        type="button"
        onClick={() => setOverlay(null)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">{loan.lender}</span>
            <StatusChip status={loan.status === 'closed' ? 'closed' : 'active'} />
            {!loan.scheduleConfirmed && loan.status === 'active' && <StatusChip status="unconfirmed" />}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">{loan.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {loan.status === 'active' && (
            <>
              <button
                type="button"
                onClick={() => setOverlay({ type: 'what_if', loanId: loan.id })}
                className="h-10 px-3.5 rounded-ctrl border border-scenario/40 bg-scenario-soft text-scenario text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                What if
              </button>
              <button
                type="button"
                onClick={() => openAddModal('loan', loan.id)}
                className="h-10 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:bg-elevated"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setFinalAmt(String(D(loan.currentOutstanding || '0')).replace(/\.00$/, ''));
                  setCloseOpen(true);
                }}
                className="h-10 px-3 rounded-ctrl border border-paid/40 text-paid text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-paid-soft"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Close loan
              </button>
              <button
                type="button"
                onClick={() => openRecordPayment({ liabilityKind: 'loan', liabilityId: loan.id })}
                className="h-10 px-4 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
              >
                Record payment
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main 4 / 8 split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Ring & Key Facts */}
        <div className="lg:col-span-4 space-y-6">
          <div className="flex items-center gap-5">
            <ProgressRing
              percent={repaidPct}
              size={112}
              color={loan.status === 'closed' ? 'var(--paid)' : 'var(--water)'}
              sublabel="repaid"
              celebrate={justClosed || loan.status === 'closed'}
            />
            <div>
              <span className="block text-xs text-muted">Current outstanding</span>
              <span className="font-display text-3xl font-bold text-ink tabular-nums">
                <MoneyText value={loan.status === 'closed' ? '0.00' : loan.currentOutstanding} currency={currency} locale={locale} privacy={privacy} onAddUnknown={() => openAddModal('loan', loan.id)} />
              </span>
              {loan.status === 'closed' && loan.actualClosureDate && (
                <p className="text-xs text-paid font-semibold mt-1">Closed {formatDateWithYear(loan.actualClosureDate)}</p>
              )}
            </div>
          </div>

          <dl className="border-t border-line divide-y divide-line text-sm">
            {[
              { label: 'Original principal', val: <MoneyText value={loan.originalPrincipal} currency={currency} locale={locale} privacy={privacy} onAddUnknown={() => openAddModal('loan', loan.id)} /> },
              { label: 'Monthly EMI', val: <MoneyText value={loan.emiAmount} currency={currency} locale={locale} privacy={privacy} onAddUnknown={() => openAddModal('loan', loan.id)} /> },
              { label: 'Total recorded paid', val: formatMoney(totalPaid, { currency, locale, privacy }) },
              { label: 'Interest rate', val: loan.interestRate ? `${loan.interestRate}% p.a. (${loan.interestMethod})` : 'Not entered' },
              { label: 'EMI due day', val: loan.emiDueDay ? `Every ${loan.emiDueDay}${loan.emiDueDay === 1 ? 'st' : loan.emiDueDay === 2 ? 'nd' : loan.emiDueDay === 3 ? 'rd' : 'th'}` : 'Not entered' },
              { label: 'Instalments left', val: proj.remainingMonths !== null ? `${proj.remainingMonths} months` : 'Unknown' },
              {
                label: 'Expected closure',
                val: proj.expectedClosureDate ? (
                  <span className="inline-flex items-center gap-1">
                    ≈ {formatMonthYear(proj.expectedClosureDate)}
                  </span>
                ) : (
                  'Needs balance & EMI'
                ),
              },
              {
                label: 'Est. remaining interest',
                val: (
                  <MoneyText
                    value={proj.estimatedInterestRemaining}
                    kind="estimate"
                    assumptions={proj.assumptions}
                    currency={currency}
                    locale={locale}
                    privacy={privacy}
                  />
                ),
              },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between py-2.5 gap-3">
                <dt className="text-muted text-xs">{row.label}</dt>
                <dd className="font-semibold text-ink text-right tabular-nums text-xs sm:text-sm">{row.val}</dd>
              </div>
            ))}
          </dl>

          {proj.assumptions.length > 0 && (
            <div className="p-3 rounded-panel bg-elevated border border-line text-[11px] text-muted space-y-1">
              <strong className="text-ink block">Calculation assumptions</strong>
              {proj.assumptions.map((a, i) => (
                <p key={i}>• {a}</p>
              ))}
            </div>
          )}
        </div>

        {/* Right: Signature Instalment Tiles + Tabs */}
        <div className="lg:col-span-8 space-y-6">
          {/* SIGNATURE: Instalment Tiles (one tile per EMI) */}
          {totalTiles > 0 && (
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <h3 className="font-display text-sm font-bold text-ink">
                  Instalment progress ({paidTiles} of {totalTiles} paid)
                </h3>
                <span className="text-[11px] text-muted">Each tile = 1 EMI</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: Math.min(totalTiles, 72) }).map((_, i) => {
                  const isPaid = i < paidTiles;
                  const schedRow = !isPaid ? proj.schedule[i - paidTiles] : undefined;
                  const tone = isPaid
                    ? 'bg-paid border-paid'
                    : schedRow?.status === 'overdue'
                      ? 'bg-overdue-soft border-overdue'
                      : schedRow?.status === 'soon'
                        ? 'bg-sun-soft border-sun'
                        : 'bg-surface border-line';
                  return (
                    <span
                      key={i}
                      title={
                        isPaid
                          ? `EMI #${i + 1} paid`
                          : schedRow
                            ? `EMI #${schedRow.number} · ${formatShortDate(schedRow.dueDate)}`
                            : `EMI #${i + 1}`
                      }
                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-[5px] border transition ${tone}`}
                    />
                  );
                })}
                {totalTiles > 72 && (
                  <span className="text-[11px] text-muted self-center ml-1">+{totalTiles - 72} more</span>
                )}
              </div>
            </div>
          )}

          {/* Sub-tabs */}
          <div className="flex gap-5 border-b border-line text-sm">
            {([
              { id: 'schedule', label: `Schedule (${proj.schedule.length})` },
              { id: 'history', label: `History (${loanPayments.length})` },
              { id: 'docs', label: `Docs & notes (${docs.length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`pb-2.5 font-semibold border-b-2 transition -mb-px ${
                  tab === t.id ? 'border-water text-water' : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'schedule' && (
            <div className="overflow-x-auto">
              {proj.schedule.length === 0 ? (
                <p className="text-sm text-muted py-6">No projected schedule available yet.</p>
              ) : (
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="text-left text-muted border-b border-line text-[11px] uppercase tracking-wider">
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Due</th>
                      <th className="py-2 px-2 text-right">EMI</th>
                      <th className="py-2 px-2 text-right hidden sm:table-cell">Principal</th>
                      <th className="py-2 px-2 text-right hidden sm:table-cell">Interest</th>
                      <th className="py-2 px-2 text-right">Balance</th>
                      <th className="py-2 pl-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line tabular-nums">
                    {proj.schedule.slice(0, 36).map((row) => (
                      <tr key={row.number} className="hover:bg-elevated/50">
                        <td className="py-2.5 pr-3 text-muted">{row.number}</td>
                        <td className="py-2.5 pr-3 font-medium text-ink">{formatShortDate(row.dueDate)}</td>
                        <td className="py-2.5 px-2 text-right">{formatMoney(row.emi, { currency, locale, privacy })}</td>
                        <td className="py-2.5 px-2 text-right hidden sm:table-cell text-muted">{formatMoney(row.principal, { currency, locale, privacy })}</td>
                        <td className="py-2.5 px-2 text-right hidden sm:table-cell text-muted">{formatMoney(row.interest, { currency, locale, privacy })}</td>
                        <td className="py-2.5 px-2 text-right font-medium text-ink">≈ {formatMoney(row.closingBalance, { currency, locale, privacy })}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <StatusChip status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="border-t border-line">
              {loanPayments.length === 0 ? (
                <p className="text-sm text-muted py-6">No payments recorded yet.</p>
              ) : (
                loanPayments.map((p) => (
                  <div key={p.id} className={`flex items-center justify-between gap-3 py-3 border-b border-line text-sm ${p.isVoided ? 'opacity-50 line-through' : ''}`}>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink capitalize">{p.kind.replace('_', ' ')}</span>
                        {p.method && <span className="text-[11px] text-muted uppercase">{p.method.replace('_', ' ')}</span>}
                        {p.isVoided && <span className="text-[10px] text-overdue font-semibold no-underline">VOIDED</span>}
                      </div>
                      <p className="text-xs text-muted">
                        {formatDateWithYear(p.paymentDate)} · {formatTime12(p.paymentTime)}
                        {p.reference ? ` · Ref: ${p.reference}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-semibold text-ink tabular-nums">
                        {formatMoney(p.amount, { currency: p.currency, locale, privacy })}
                      </span>
                      {!p.isVoided && (
                        <button
                          type="button"
                          onClick={() => voidPayment(p.id, 'Marked voided from loan history')}
                          className="text-[11px] text-muted hover:text-overdue underline"
                        >
                          Void
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'docs' && (
            <div className="space-y-4">
              {loan.notes && (
                <div className="p-3.5 rounded-panel bg-surface border border-line text-sm text-ink">
                  <strong className="block text-xs text-muted mb-1">Notes</strong>
                  {loan.notes}
                </div>
              )}
              {docs.length === 0 ? (
                <p className="text-xs text-muted">No receipts or loan agreements attached yet. Attach receipts when recording a payment.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {docs.map((d) => (
                    <a
                      key={d.id}
                      href={d.dataUrl}
                      download={d.name}
                      className="p-3 rounded-panel border border-line bg-surface hover:border-water text-xs font-medium text-ink truncate"
                    >
                      {d.name}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Close Loan Sheet */}
      <Sheet open={closeOpen} onClose={() => setCloseOpen(false)} title={`Close ${loan.name}`}>
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Closing removes this loan from active debt totals while keeping its entire payment history safe in History.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Closure date</label>
              <input type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Final payment</label>
              <AmountInput value={finalAmt} onChange={setFinalAmt} currencySymbol={CURRENCY_SYMBOL[currency]} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              closeLoan(loan.id, closeDate, finalAmt || '0', 'Loan marked closed by user');
              setCloseOpen(false);
              setJustClosed(true);
            }}
            className="w-full h-11 rounded-ctrl bg-paid text-white text-sm font-semibold"
          >
            Confirm loan closure
          </button>
        </div>
      </Sheet>
    </div>
  );
};
