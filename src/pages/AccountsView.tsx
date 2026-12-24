import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowLeftRight, Check, Scale } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getTotalBankBalance } from '../lib/finance/engine';
import { daysSince, formatTimestampLocal } from '../lib/dates';
import { CURRENCY_SYMBOL, D, formatMoney, subMoney } from '../lib/finance/money';
import { AmountInput } from '../components/ui/Primitives';

export const AccountsView: React.FC = () => {
  const {
    data,
    openAddModal,
    updateAccountBalance,
    setOverlay,
  } = useFinance();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftBal, setDraftBal] = useState('');

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;
  const total = useMemo(() => getTotalBankBalance(data.accounts), [data.accounts]);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4 py-4 border-y border-line">
        <div>
          <span className="block text-xs text-muted">Total across {data.accounts.length} account{data.accounts.length !== 1 ? 's' : ''}</span>
          <span className="font-display text-3xl sm:text-4xl font-bold text-ink tabular-nums">
            {formatMoney(total, { currency, locale, privacy })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {data.accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => openAddModal('transfer')}
              className="h-10 px-3.5 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5 hover:bg-elevated"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Transfer
            </button>
          )}
          <button
            type="button"
            onClick={() => openAddModal('account')}
            className="h-10 px-3.5 rounded-ctrl bg-water text-white text-xs font-semibold hover:opacity-90"
          >
            ＋ Add account
          </button>
        </div>
      </div>

      <div className="border-t border-line">
        {data.accounts.map((acc) => {
          const staleDays = daysSince(acc.lastUpdatedAt);
          const isStale = staleDays >= 14;
          const isEditing = editingId === acc.id;

          return (
            <div
              key={acc.id}
              onClick={() => !isEditing && setOverlay({ type: 'account_detail', id: acc.id })}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-b border-line hover:bg-elevated/60 -mx-2 px-2 rounded-ctrl cursor-pointer transition"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-base font-semibold text-ink">{acc.name}</span>
                  <span className="text-xs text-muted capitalize">{acc.bankName} · {acc.type}</span>
                  {isStale && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-sun-soft text-sun-ink border border-sun/30">
                      <AlertCircle className="w-3 h-3" />
                      Updated {staleDays}d ago
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted mt-0.5">
                  Last updated {formatTimestampLocal(acc.lastUpdatedAt, data.settings.timezone)}
                </p>
              </div>

              <div
                className="flex items-center gap-3 shrink-0"
                onClick={(e) => isEditing && e.stopPropagation()}
              >
                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <div className="w-36">
                      <AmountInput
                        value={draftBal}
                        onChange={setDraftBal}
                        currencySymbol={CURRENCY_SYMBOL[acc.currency]}
                        autoFocus
                        selectOnMount
                      />
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (draftBal !== '') {
                          updateAccountBalance(acc.id, draftBal, 'Inline balance update', 'update');
                        }
                        setEditingId(null);
                      }}
                      className="h-10 px-3 rounded-ctrl bg-paid text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Save
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="font-display text-xl font-bold text-ink tabular-nums">
                      {formatMoney(acc.balance, { currency: acc.currency, locale, privacy })}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(acc.id);
                        setDraftBal(String(D(acc.balance)).replace(/\.00$/, ''));
                      }}
                      className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink hover:bg-elevated"
                    >
                      Update balance
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AccountDetailView: React.FC<{ accountId: string }> = ({ accountId }) => {
  const { data, setOverlay, updateAccountBalance } = useFinance();
  const account = data.accounts.find((a) => a.id === accountId);
  const [reconciling, setReconciling] = useState(false);
  const [realBalance, setRealBalance] = useState('');
  const [reason, setReason] = useState('');

  if (!account) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-muted">Account not found.</p>
        <button type="button" onClick={() => setOverlay(null)} className="mt-3 text-sm text-water underline">
          Back
        </button>
      </div>
    );
  }

  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;
  const history = data.balanceHistory.filter((h) => h.accountId === account.id);
  const txns = data.transactions.filter((t) => t.accountId === account.id || t.toAccountId === account.id);
  const diff = realBalance !== '' ? subMoney(realBalance, account.balance) : '0.00';

  return (
    <div className="space-y-6 pb-10">
      <button
        type="button"
        onClick={() => setOverlay(null)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" /> Back to accounts
      </button>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="text-xs text-muted uppercase tracking-wider font-semibold">
            {account.bankName} · {account.type}
          </span>
          <h1 className="font-display text-3xl font-bold text-ink mt-1">{account.name}</h1>
          <p className="font-display text-4xl font-bold text-water tabular-nums mt-2">
            {formatMoney(account.balance, { currency: account.currency, locale, privacy })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setReconciling((v) => !v);
            setRealBalance(String(D(account.balance)).replace(/\.00$/, ''));
          }}
          className="h-10 px-4 rounded-ctrl border border-line bg-surface text-sm font-semibold text-ink inline-flex items-center gap-2 hover:bg-elevated"
        >
          <Scale className="w-4 h-4" />
          Reconcile balance
        </button>
      </div>

      {reconciling && (
        <div className="p-4 rounded-panel border border-water/40 bg-water-soft/30 space-y-3 animate-fade">
          <p className="text-xs text-ink font-semibold">
            Reconcile against your real bank statement (does not corrupt historical income/expense)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Actual balance in bank</label>
              <AmountInput value={realBalance} onChange={setRealBalance} currencySymbol={CURRENCY_SYMBOL[account.currency]} autoFocus />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Reason / note</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Unrecorded bank fee or interest"
                className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs tabular-nums">
              Adjustment difference:{' '}
              <strong className={D(diff).isNegative() ? 'text-overdue' : 'text-paid'}>
                {formatMoney(diff, { currency: account.currency, locale, privacy, signed: true })}
              </strong>
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setReconciling(false)} className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-medium text-muted">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateAccountBalance(account.id, realBalance, reason || 'Balance reconciliation', 'reconcile');
                  setReconciling(false);
                  setReason('');
                }}
                className="h-9 px-4 rounded-ctrl bg-water text-white text-xs font-semibold"
              >
                Save adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section>
          <h3 className="font-display text-base font-bold text-ink mb-3">Balance history</h3>
          {history.length === 0 ? (
            <p className="text-xs text-muted">No updates recorded yet.</p>
          ) : (
            <div className="border-t border-line">
              {history.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-3 py-3 border-b border-line text-sm">
                  <div>
                    <p className="font-medium text-ink capitalize">{h.kind}{h.reason ? ` · ${h.reason}` : ''}</p>
                    <p className="text-xs text-muted">{formatTimestampLocal(h.recordedAt, data.settings.timezone)}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-ink">{formatMoney(h.newBalance, { currency: account.currency, locale, privacy })}</div>
                    <div className={`text-xs ${D(h.delta).isNegative() ? 'text-overdue' : 'text-paid'}`}>
                      {formatMoney(h.delta, { currency: account.currency, locale, privacy, signed: true })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h3 className="font-display text-base font-bold text-ink mb-3">Linked transactions</h3>
          {txns.length === 0 ? (
            <p className="text-xs text-muted">No transactions linked to this account.</p>
          ) : (
            <div className="border-t border-line">
              {txns.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 py-3 border-b border-line text-sm">
                  <div>
                    <p className="font-medium text-ink">{t.description || t.category}</p>
                    <p className="text-xs text-muted">{t.date} · {t.type === 'transfer' ? 'Internal transfer' : t.category}</p>
                  </div>
                  <span className={`font-semibold tabular-nums ${t.type === 'income' ? 'text-paid' : t.type === 'transfer' ? 'text-muted' : 'text-ink'}`}>
                    {formatMoney(t.amount, { currency: t.currency, locale, privacy })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
