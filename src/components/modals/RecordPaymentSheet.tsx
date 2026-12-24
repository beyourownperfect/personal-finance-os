import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Paperclip, ShieldAlert } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { LiabilityKind, Payment, PaymentKind, PaymentMethod } from '../../types/finance';
import { currentTimeHHMM, formatShortDate, formatTime12 } from '../../lib/dates';
import { CURRENCY_SYMBOL, D, formatMoney } from '../../lib/finance/money';
import { findPossibleDuplicatePayment, getCreditCardMetrics } from '../../lib/finance/engine';
import { AmountInput, Sheet } from '../ui/Primitives';

/**
 * FASTEST FLOW IN THE APP: Record Payment
 * From any row: 2 taps (Record -> Save payment).
 * Prefilled & auto-selected huge AmountInput, smart chips (EMI / Minimum / Statement / Other),
 * live duplicate detection, optional expandable details, receipt upload, source account adjustment.
 */
export const RecordPaymentSheet: React.FC = () => {
  const { data, today, recordTarget, closeRecordPayment, recordPayment, showToast, addDocument } =
    useFinance();

  const open = recordTarget !== null;
  const currency = data.settings.currency;
  const locale = data.settings.locale;

  // Build ordered liability options (most urgent first)
  const liabilityOptions = useMemo(() => {
    const opts: {
      kind: LiabilityKind;
      id: string;
      name: string;
      sub: string;
      suggestedAmount: string;
      statementId?: string;
      instalmentId?: string;
      minAmount?: string;
      stmtAmount?: string;
    }[] = [];

    for (const l of data.loans.filter((x) => x.status === 'active')) {
      opts.push({
        kind: 'loan',
        id: l.id,
        name: l.name,
        sub: l.lender,
        suggestedAmount: l.emiAmount || l.currentOutstanding || '',
      });
    }
    for (const c of data.creditCards) {
      const m = getCreditCardMetrics(c, data.statements, data.payments);
      opts.push({
        kind: 'credit_card',
        id: c.id,
        name: c.name,
        sub: c.bankName,
        suggestedAmount: m.statementRemaining || m.totalOutstanding,
        statementId: m.activeStatement?.id,
        minAmount: m.minimumDueRemaining || undefined,
        stmtAmount: m.statementRemaining || undefined,
      });
    }
    for (const pl of data.payLater) {
      const nextInst = pl.instalments.find((i) => i.status !== 'paid');
      opts.push({
        kind: 'pay_later',
        id: pl.id,
        name: pl.provider,
        sub: nextInst ? `Instalment #${nextInst.number}` : 'Pay later',
        suggestedAmount: nextInst ? nextInst.amount : pl.monthlyDue || pl.totalOutstanding,
        instalmentId: nextInst?.id,
      });
    }
    for (const rec of data.recurring.filter((r) => r.active && r.kind === 'expense')) {
      opts.push({
        kind: 'recurring',
        id: rec.id,
        name: rec.name,
        sub: rec.category,
        suggestedAmount: rec.amount,
      });
    }
    return opts;
  }, [data]);

  const [selectedKey, setSelectedKey] = useState('');
  const [amount, setAmount] = useState('');
  const [payKind, setPayKind] = useState<PaymentKind>('emi');
  const [showMore, setShowMore] = useState(false);
  const [paymentDate, setPaymentDate] = useState(today);
  const [paymentTime, setPaymentTime] = useState(() => currentTimeHHMM(data.settings.timezone));
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<{ name: string; dataUrl: string; type: string; size: number } | null>(
    null
  );
  const [error, setError] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<Payment | null>(null);

  useEffect(() => {
    if (!open) return;
    const due = recordTarget?.dueItem;
    const tKind = due?.liabilityKind ?? recordTarget?.liabilityKind;
    const tId = due?.liabilityId ?? recordTarget?.liabilityId;
    const match =
      liabilityOptions.find((o) => o.kind === tKind && o.id === tId) ?? liabilityOptions[0];

    if (match) {
      setSelectedKey(`${match.kind}:${match.id}`);
      const initialAmt = due?.remainingAmount ?? match.suggestedAmount;
      setAmount(initialAmt ? String(D(initialAmt).toDecimalPlaces(2)).replace(/\.00$/, '') : '');
      setPayKind(
        due?.paymentKind ??
          (match.kind === 'loan'
            ? 'emi'
            : match.kind === 'credit_card'
              ? 'statement'
              : match.kind === 'pay_later'
                ? 'instalment'
                : 'bill')
      );
    } else {
      setSelectedKey('');
      setAmount('');
    }
    setPaymentDate(today);
    setPaymentTime(currentTimeHHMM(data.settings.timezone));
    setSourceAccountId('');
    setReference('');
    setNotes('');
    setReceiptFile(null);
    setShowMore(false);
    setError('');
    setDuplicateWarning(null);
  }, [open, recordTarget, liabilityOptions, today, data.settings.timezone]);

  const activeOpt = liabilityOptions.find((o) => `${o.kind}:${o.id}` === selectedKey);

  const commitSave = (bypassDuplicate = false) => {
    if (!activeOpt) {
      setError('Select a liability or bill first.');
      return;
    }
    if (!amount || D(amount).lte(0)) {
      setError('Enter a payment amount greater than zero.');
      return;
    }

    if (!bypassDuplicate) {
      const dup = findPossibleDuplicatePayment(data.payments, {
        liabilityId: activeOpt.id,
        amount,
        paymentDate,
      });
      if (dup) {
        setDuplicateWarning(dup);
        return;
      }
    }

    let docId: string | undefined;
    if (receiptFile) {
      docId = addDocument({
        name: receiptFile.name,
        mimeType: receiptFile.type || 'image/png',
        sizeBytes: receiptFile.size,
        dataUrl: receiptFile.dataUrl,
        linkedKind: activeOpt.kind,
        linkedId: activeOpt.id,
        notes: `Receipt for ${paymentDate} payment`,
      });
    }

    const { undo } = recordPayment({
      liabilityKind: activeOpt.kind,
      liabilityId: activeOpt.id,
      liabilityName: activeOpt.name,
      statementId: recordTarget?.dueItem?.statementId ?? activeOpt.statementId,
      instalmentId: recordTarget?.dueItem?.instalmentId ?? activeOpt.instalmentId,
      amount,
      currency,
      paymentDate,
      paymentTime,
      kind: payKind,
      status: 'paid',
      method,
      sourceAccountId: sourceAccountId || undefined,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
      receiptDocId: docId,
    });

    closeRecordPayment();
    showToast({
      text: `Payment saved · ${formatMoney(amount, { currency, locale })}`,
      subtext: `${activeOpt.name} · Recorded by you`,
      kind: 'success',
      onUndo: undo,
    });
  };

  return (
    <Sheet
      open={open}
      onClose={closeRecordPayment}
      title={activeOpt ? `Record payment` : 'Record payment'}
      subtitle={activeOpt ? `${activeOpt.name} · ${activeOpt.sub}` : 'Choose what you paid'}
    >
      {liabilityOptions.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-muted">No active loans, cards, or bills yet.</p>
          <p className="text-xs text-muted mt-1">Add one from the ＋ menu first.</p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitSave(false);
          }}
          className="space-y-4"
        >
          {/* Picker only shown when opened globally without preselected target */}
          {!recordTarget?.dueItem && !recordTarget?.liabilityId && (
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Liability / bill</label>
              <select
                value={selectedKey}
                onChange={(e) => {
                  const k = e.target.value;
                  setSelectedKey(k);
                  const found = liabilityOptions.find((o) => `${o.kind}:${o.id}` === k);
                  if (found?.suggestedAmount) {
                    setAmount(String(D(found.suggestedAmount).toDecimalPlaces(2)).replace(/\.00$/, ''));
                  }
                  setDuplicateWarning(null);
                }}
                className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink"
              >
                {liabilityOptions.map((o) => (
                  <option key={`${o.kind}:${o.id}`} value={`${o.kind}:${o.id}`}>
                    {o.name} ({o.sub})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Huge auto-selected AmountInput */}
          <div>
            <label htmlFor="pay-amount-input" className="block text-xs font-medium text-muted mb-1.5">
              Amount paid
            </label>
            <AmountInput
              id="pay-amount-input"
              value={amount}
              onChange={(v) => {
                setAmount(v);
                setError('');
                setDuplicateWarning(null);
              }}
              currencySymbol={CURRENCY_SYMBOL[currency]}
              autoFocus
              selectOnMount
              large
            />
          </div>

          {/* Quick-fill chips */}
          {activeOpt && (
            <div className="flex flex-wrap gap-2">
              {activeOpt.kind === 'loan' && (
                <>
                  {activeOpt.suggestedAmount && (
                    <button
                      type="button"
                      onClick={() => {
                        setAmount(String(D(activeOpt.suggestedAmount)).replace(/\.00$/, ''));
                        setPayKind('emi');
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        payKind === 'emi'
                          ? 'bg-water-soft border-water text-water'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      EMI
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPayKind('extra_principal')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      payKind === 'extra_principal'
                        ? 'bg-water-soft border-water text-water'
                        : 'bg-elevated border-line text-muted hover:text-ink'
                    }`}
                  >
                    Extra principal
                  </button>
                </>
              )}
              {activeOpt.kind === 'credit_card' && (
                <>
                  {activeOpt.minAmount && D(activeOpt.minAmount).gt(0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAmount(String(D(activeOpt.minAmount)).replace(/\.00$/, ''));
                        setPayKind('minimum');
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        payKind === 'minimum'
                          ? 'bg-sun-soft border-sun text-sun-ink'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      Minimum ({formatMoney(activeOpt.minAmount, { currency, locale })})
                    </button>
                  )}
                  {activeOpt.stmtAmount && D(activeOpt.stmtAmount).gt(0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAmount(String(D(activeOpt.stmtAmount)).replace(/\.00$/, ''));
                        setPayKind('statement');
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        payKind === 'statement'
                          ? 'bg-water-soft border-water text-water'
                          : 'bg-elevated border-line text-muted hover:text-ink'
                      }`}
                    >
                      Statement ({formatMoney(activeOpt.stmtAmount, { currency, locale })})
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => setPayKind('other')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  payKind === 'other'
                    ? 'bg-water-soft border-water text-water'
                    : 'bg-elevated border-line text-muted hover:text-ink'
                }`}
              >
                Other
              </button>
            </div>
          )}

          {/* Timestamp line */}
          <div className="text-xs text-muted">
            Paid {paymentDate === today ? 'today' : formatShortDate(paymentDate)}, {formatTime12(paymentTime)}
          </div>

          {/* Duplicate warning */}
          {duplicateWarning && (
            <div className="p-3.5 rounded-panel bg-sun-soft border border-sun/40 text-xs space-y-2">
              <div className="flex items-start gap-2 text-sun-ink font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p>Possible duplicate payment detected</p>
                  <p className="font-normal mt-0.5">
                    You already recorded {formatMoney(duplicateWarning.amount, { currency, locale })} for{' '}
                    {duplicateWarning.liabilityName} on {formatShortDate(duplicateWarning.paymentDate)} at{' '}
                    {formatTime12(duplicateWarning.paymentTime)}.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => commitSave(true)}
                  className="px-3 py-1.5 rounded-ctrl bg-sun-ink text-white font-semibold"
                >
                  Save anyway
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(null)}
                  className="px-3 py-1.5 rounded-ctrl bg-surface border border-line text-ink font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {error && <p className="text-xs font-medium text-overdue">{error}</p>}

          {/* Primary Save button */}
          <button
            type="submit"
            className="w-full h-12 rounded-ctrl bg-water text-white font-semibold text-sm hover:opacity-95 active:scale-[0.99] transition touch-target"
          >
            Save payment
          </button>

          {/* Expandable more details */}
          <div className="border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center justify-between w-full text-xs font-semibold text-muted hover:text-ink py-1"
            >
              <span>More details (date, account, reference, receipt)</span>
              {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showMore && (
              <div className="grid grid-cols-2 gap-3 mt-3 animate-fade">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">Date</label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-ctrl border border-line bg-surface text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">Time</label>
                  <input
                    type="time"
                    value={paymentTime}
                    onChange={(e) => setPaymentTime(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-ctrl border border-line bg-surface text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">Method</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    className="w-full h-10 px-2.5 rounded-ctrl border border-line bg-surface text-xs text-ink"
                  >
                    <option value="upi">UPI</option>
                    <option value="auto_debit">Auto-debit / NACH</option>
                    <option value="bank_transfer">Bank transfer (NEFT/IMPS)</option>
                    <option value="card">Card</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
                    Deduct from account (optional)
                  </label>
                  <select
                    value={sourceAccountId}
                    onChange={(e) => setSourceAccountId(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-ctrl border border-line bg-surface text-xs text-ink"
                  >
                    <option value="">Do not adjust account</option>
                    {data.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatMoney(a.balance, { currency, locale })})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-muted mb-1">Reference / UTR</label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Optional transaction ID"
                    className="w-full h-10 px-3 rounded-ctrl border border-line bg-surface text-xs text-ink"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-muted mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note"
                    className="w-full p-2.5 rounded-ctrl border border-line bg-surface text-xs text-ink"
                  />
                </div>
                <div className="col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-water cursor-pointer hover:opacity-80">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{receiptFile ? `Attached: ${receiptFile.name}` : 'Attach receipt or screenshot'}</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setReceiptFile({
                            name: file.name,
                            dataUrl: String(reader.result),
                            type: file.type,
                            size: file.size,
                          });
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-muted pt-1">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Recorded by you, not verified by lender.</span>
          </p>
        </form>
      )}
    </Sheet>
  );
};
