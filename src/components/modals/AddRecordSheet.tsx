import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard as CardIcon,
  Landmark,
  ReceiptIndianRupee,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { useFinance, type AddModalKind } from '../../context/FinanceContext';
import type { AccountType, InterestMethod, TransactionType } from '../../types/finance';
import { CURRENCY_SYMBOL, D, formatMoney } from '../../lib/finance/money';
import { addDays, currentTimeHHMM, formatMonthYear } from '../../lib/dates';
import { projectLoan } from '../../lib/finance/engine';
import { AmountInput, Sheet } from '../ui/Primitives';

const MENU_ITEMS: { kind: AddModalKind; title: string; desc: string; icon: React.ReactNode }[] = [
  { kind: 'account', title: 'Bank or cash account', desc: 'Savings, salary, wallet, cash', icon: <Landmark className="w-5 h-5" /> },
  { kind: 'loan', title: 'Loan', desc: 'Home, car, personal, no-cost EMI', icon: <ReceiptIndianRupee className="w-5 h-5" /> },
  { kind: 'credit_card', title: 'Credit card', desc: 'Statement & minimum due tracked separately', icon: <CardIcon className="w-5 h-5" /> },
  { kind: 'pay_later', title: 'Pay later', desc: 'Amazon Pay Later & split plans', icon: <ShoppingBag className="w-5 h-5" /> },
  { kind: 'transaction', title: 'Income or expense', desc: 'Quick daily entry or card purchase', icon: <TrendingUp className="w-5 h-5" /> },
  { kind: 'recurring', title: 'Recurring income / bill', desc: 'Salary, rent, utilities schedule', icon: <CalendarClock className="w-5 h-5" /> },
  { kind: 'transfer', title: 'Internal transfer', desc: 'Move between accounts (not an expense)', icon: <ArrowLeftRight className="w-5 h-5" /> },
];

export const AddRecordSheet: React.FC = () => {
  const {
    data,
    today,
    addModal,
    openAddModal,
    closeAddModal,
    saveAccount,
    saveLoan,
    saveCreditCard,
    addCardStatement,
    savePayLater,
    addTransaction,
    saveRecurring,
    setOverlay,
  } = useFinance();

  const kind = addModal.kind;
  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const sym = CURRENCY_SYMBOL[currency];

  // Shared form state reset on open/kind change
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [amount2, setAmount2] = useState('');
  const [amount3, setAmount3] = useState('');
  const [rate, setRate] = useState('');
  const [method, setMethod] = useState<InterestMethod>('reducing');
  const [accType, setAccType] = useState<AccountType>('savings');
  const [dayOfMonth, setDayOfMonth] = useState('5');
  const [totalTenure, setTotalTenure] = useState('');
  const [tenure, setTenure] = useState('');
  const [date1, setDate1] = useState(today);
  const [date2, setDate2] = useState(addDays(today, 20));
  const [confirmed, setConfirmed] = useState(true);
  const [txnType, setTxnType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState(data.settings.categories.expense[0] || 'Groceries');
  const [accId, setAccId] = useState(data.accounts[0]?.id || '');
  const [toAccId, setToAccId] = useState(data.accounts[1]?.id || '');
  const [cardId, setCardId] = useState(addModal.prefillId || data.creditCards[0]?.id || '');
  const [notes, setNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!addModal.open) return;
    setError('');
    setName('');
    setProvider('');
    setAmount('');
    setAmount2('');
    setAmount3('');
    setRate('');
    setMethod('reducing');
    setAccType('savings');
    setDayOfMonth('5');
    setTenure('');
    setDate1(today);
    setDate2(addDays(today, 20));
    setConfirmed(true);
    setNotes('');
    setEditReason('');
    setAccId(data.accounts[0]?.id || '');
    setToAccId(data.accounts[1]?.id || '');
    setCardId(addModal.prefillId || data.creditCards[0]?.id || '');

    // If editing an existing loan
    if (kind === 'loan' && addModal.prefillId) {
      const existing = data.loans.find((l) => l.id === addModal.prefillId);
      if (existing) {
        setName(existing.name);
        setProvider(existing.lender);
        setAmount(existing.currentOutstanding || '');
        setAmount2(existing.emiAmount || '');
        setAmount3(existing.originalPrincipal || '');
        setRate(existing.interestRate || '');
        setMethod(existing.interestMethod);
        setDayOfMonth(String(existing.emiDueDay || 5));
        setTotalTenure(existing.totalTenureMonths ? String(existing.totalTenureMonths) : '');
        setTenure(existing.remainingInstalments !== undefined ? String(existing.remainingInstalments) : '');
        setDate1(existing.startDate || '');
        setConfirmed(existing.scheduleConfirmed);
        setNotes(existing.notes || '');
      }
    }
    if (kind === 'credit_card' && addModal.prefillId) {
      const existing = data.creditCards.find((c) => c.id === addModal.prefillId);
      if (existing) {
        setName(existing.name);
        setProvider(existing.bankName);
        setAmount(existing.totalOutstanding);
        setAmount2(existing.statementBalance || '');
        setAmount3(existing.minimumDue || '');
        setDayOfMonth(String(existing.dueDay || 31));
        setDate2(existing.nextDueDate || '');
        setConfirmed(existing.scheduleConfirmed);
        setNotes(existing.notes || '');
      }
    }

    if (kind === 'recurring' && addModal.prefillId) {
      const existing = data.recurring.find((r) => r.id === addModal.prefillId);
      if (existing) {
        setName(existing.name);
        setTxnType(existing.kind);
        setAmount(existing.amount);
        setCategory(existing.category);
        setDayOfMonth(String(existing.dayOfMonth));
        setDate2(existing.nextDueDate);
        setConfirmed(existing.confirmed);
        setNotes(existing.notes || '');
      }
    }
  }, [addModal.open, kind, addModal.prefillId, today, data.accounts, data.creditCards, data.loans, data.recurring]);

  // Live preview for Add/Edit Loan (spec 4.8!)
  const loanPreview = useMemo(() => {
    if (kind !== 'loan' || (!amount && !amount2)) return null;
    const tempLoan = {
      id: 'preview',
      name: name || 'Loan',
      lender: provider || 'Lender',
      currentOutstanding: amount || undefined,
      emiAmount: amount2 || undefined,
      originalPrincipal: amount3 || undefined,
      interestRate: rate || undefined,
      interestMethod: method,
      emiDueDay: Number(dayOfMonth) || 5,
      remainingInstalments: tenure ? Number(tenure) : undefined,
      status: 'active' as const,
      scheduleConfirmed: confirmed,
      currency,
      createdAt: today,
      updatedAt: today,
    };
    return projectLoan(tempLoan, [], today);
  }, [kind, name, provider, amount, amount2, amount3, rate, method, dayOfMonth, tenure, confirmed, currency, today]);

  const titleMap: Record<AddModalKind, string> = {
    menu: 'Add a financial record',
    account: 'Add bank or cash account',
    loan: addModal.prefillId ? 'Edit loan' : 'Add loan',
    credit_card: 'Add credit card',
    pay_later: 'Add pay later plan',
    transaction: 'Add income or expense',
    recurring: 'Add recurring schedule',
    transfer: 'Record internal transfer',
    statement: 'Add credit card statement',
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (kind === 'account') {
      if (!name.trim()) return setError('Enter an account name.');
      if (!amount) return setError('Enter the current balance.');
      saveAccount({
        name: name.trim(),
        bankName: provider.trim() || 'Bank',
        type: accType,
        balance: amount,
        openingBalance: amount2 || undefined,
        currency,
        notes: notes.trim() || undefined,
      });
      closeAddModal();
      return;
    }

    if (kind === 'loan') {
      if (!name.trim()) return setError('Enter a loan name.');
      if (!amount && !amount2) return setError('Enter at least the current outstanding balance or monthly EMI.');
      const existing = addModal.prefillId ? data.loans.find((l) => l.id === addModal.prefillId) : undefined;
      if (existing && (existing.currentOutstanding !== amount || existing.emiAmount !== amount2) && !editReason.trim()) {
        return setError('Add a brief reason for changing money fields (stored in Audit Log).');
      }
      const id = saveLoan(
        {
          id: existing?.id,
          name: name.trim(),
          lender: provider.trim() || 'Lender',
          currentOutstanding: amount || undefined,
          emiAmount: amount2 || undefined,
          originalPrincipal: amount3 || undefined,
          interestRate: rate || undefined,
          interestMethod: method,
          emiDueDay: Math.min(31, Math.max(1, Number(dayOfMonth) || 5)),
          totalTenureMonths: totalTenure ? Number(totalTenure) : undefined,
          remainingInstalments: tenure !== '' ? Number(tenure) : undefined,
          startDate: date1 || undefined,
          status: existing?.status ?? 'active',
          scheduleConfirmed: confirmed,
          notes: notes.trim() || undefined,
          currency,
        },
        editReason.trim() || undefined
      );
      closeAddModal();
      if (!existing) setOverlay({ type: 'loan_detail', id });
      return;
    }

    if (kind === 'credit_card') {
      if (!name.trim()) return setError('Enter a card name.');
      if (!amount) return setError('Enter total outstanding balance.');
      const existing = addModal.prefillId ? data.creditCards.find((c) => c.id === addModal.prefillId) : undefined;
      const id = saveCreditCard({
        id: existing?.id,
        name: name.trim(),
        bankName: provider.trim() || 'Bank',
        totalOutstanding: amount,
        statementBalance: amount2 || undefined,
        minimumDue: amount3 || undefined,
        dueDay: Number(dayOfMonth) || undefined,
        nextDueDate: date2 || undefined,
        scheduleConfirmed: Boolean(amount2) || Boolean(amount3),
        currency,
        notes: notes.trim() || undefined,
      });
      closeAddModal();
      setOverlay({ type: 'card_detail', id });
      return;
    }

    if (kind === 'statement') {
      if (!cardId) return setError('Select a credit card.');
      if (!amount) return setError('Enter statement balance.');
      addCardStatement({
        cardId,
        periodLabel: name.trim() || formatMonthYear(date1),
        statementDate: date1,
        dueDate: date2,
        statementBalance: amount,
        minimumDue: amount2 || '0',
        notes: notes.trim() || undefined,
      });
      closeAddModal();
      return;
    }

    if (kind === 'pay_later') {
      if (!name.trim()) return setError('Enter provider name (e.g. Amazon Pay Later).');
      if (!amount) return setError('Enter total outstanding balance.');
      const count = Math.max(0, Number(tenure) || 0);
      const instAmt = amount2 || (count > 0 ? D(amount).div(count).toFixed(2) : undefined);
      const instalments =
        count > 0 && instAmt
          ? Array.from({ length: count }).map((_, i) => ({
              id: `pli_${Date.now()}_${i}`,
              number: i + 1,
              dueDate: addDays(date2, i * 30),
              amount: instAmt,
              status: 'upcoming' as const,
              paidAmount: '0.00',
            }))
          : [];
      const id = savePayLater({
        provider: name.trim(),
        totalOutstanding: amount,
        monthlyDue: instAmt,
        nextDueDate: date2,
        instalments,
        scheduleConfirmed: confirmed,
        currency,
        notes: notes.trim() || undefined,
      });
      closeAddModal();
      setOverlay({ type: 'paylater_detail', id });
      return;
    }

    if (kind === 'transaction') {
      if (!amount || D(amount).lte(0)) return setError('Enter an amount.');
      addTransaction({
        type: txnType,
        amount,
        currency,
        date: date1,
        time: currentTimeHHMM(data.settings.timezone),
        category,
        description: name.trim() || category,
        accountId: txnType === 'cc_purchase' ? undefined : accId || undefined,
        creditCardId: txnType === 'cc_purchase' ? cardId || undefined : undefined,
        notes: notes.trim() || undefined,
      });
      closeAddModal();
      return;
    }

    if (kind === 'transfer') {
      if (!amount || D(amount).lte(0)) return setError('Enter an amount.');
      if (!accId || !toAccId || accId === toAccId) {
        return setError('Choose two different accounts.');
      }
      addTransaction({
        type: 'transfer',
        amount,
        currency,
        date: date1,
        time: currentTimeHHMM(data.settings.timezone),
        category: 'Transfer',
        description: name.trim() || 'Internal transfer',
        accountId: accId,
        toAccountId: toAccId,
      });
      closeAddModal();
      return;
    }

    if (kind === 'recurring') {
      if (!name.trim()) return setError('Enter a name (e.g. Monthly Salary, Rent).');
      if (!amount || D(amount).lt(0)) return setError('Enter a valid amount.');
      const existing = addModal.prefillId ? data.recurring.find((r) => r.id === addModal.prefillId) : undefined;
      saveRecurring({
        id: existing?.id,
        name: name.trim(),
        kind: txnType === 'income' ? 'income' : 'expense',
        amount,
        category: txnType === 'income' ? 'Salary' : category,
        dayOfMonth: Math.min(31, Math.max(1, Number(dayOfMonth) || 1)),
        frequency: 'monthly',
        nextDueDate: date2,
        accountId: accId || undefined,
        confirmed,
        active: true,
        currency,
        notes: notes.trim() || undefined,
      });
      closeAddModal();
    }
  };

  return (
    <Sheet open={addModal.open} onClose={closeAddModal} title={titleMap[kind]}>
      {kind === 'menu' ? (
        <div className="space-y-1.5">
          {MENU_ITEMS.map((item) => (
            <button
              key={item.kind}
              type="button"
              onClick={() => openAddModal(item.kind)}
              className="w-full flex items-center gap-3.5 p-3 rounded-panel border border-transparent hover:border-line hover:bg-elevated text-left transition touch-target"
            >
              <span className="w-10 h-10 rounded-ctrl bg-water-soft text-water flex items-center justify-center shrink-0">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{item.title}</span>
                <span className="block text-xs text-muted">{item.desc}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {kind === 'account' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Account name *</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. HDFC Salary" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Bank / institution</label>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. HDFC Bank" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Current balance *</label>
                  <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} autoFocus />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Account type</label>
                  <select value={accType} onChange={(e) => setAccType(e.target.value as AccountType)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    <option value="savings">Savings</option>
                    <option value="salary">Salary</option>
                    <option value="current">Current</option>
                    <option value="cash">Cash</option>
                    <option value="wallet">Wallet</option>
                    <option value="deposit">Deposit</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {kind === 'loan' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Loan name *</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Car Loan" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Lender</label>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. ICICI Bank" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Current outstanding</label>
                  <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} placeholder="Leave blank if unknown" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Monthly EMI</label>
                  <AmountInput value={amount2} onChange={setAmount2} currencySymbol={sym} placeholder="Leave blank if unknown" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Interest % p.a.</label>
                  <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="e.g. 10.5" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Method</label>
                  <select value={method} onChange={(e) => setMethod(e.target.value as InterestMethod)} className="w-full h-11 px-2 rounded-ctrl border border-line bg-surface text-xs text-ink">
                    <option value="reducing">Reducing</option>
                    <option value="flat">Flat / 0%</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">EMI due day</label>
                  <input value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} inputMode="numeric" placeholder="5" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink tabular-nums" />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Original principal</label>
                  <AmountInput value={amount3} onChange={setAmount3} currencySymbol={sym} placeholder="Optional" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Total tenure (months)</label>
                  <input value={totalTenure} onChange={(e) => setTotalTenure(e.target.value)} inputMode="numeric" placeholder="e.g. 36" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">EMIs remaining</label>
                  <input value={tenure} onChange={(e) => setTenure(e.target.value)} inputMode="numeric" placeholder="e.g. 36" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink tabular-nums" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">First / next EMI start date</label>
                <input type="date" value={date1} onChange={(e) => setDate1(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="rounded" />
                Schedule confirmed (enables reminders & calendar totals)
              </label>

              {/* Live preview of what can be calculated */}
              {loanPreview && (
                <div className="p-3 rounded-panel bg-elevated border border-line text-xs space-y-1">
                  <div className="font-semibold text-ink">Live calculation preview</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
                    <span>
                      Closure:{' '}
                      <strong className="text-ink">
                        {loanPreview.expectedClosureDate ? `≈ ${formatMonthYear(loanPreview.expectedClosureDate)}` : 'Needs balance & EMI'}
                      </strong>
                    </span>
                    <span>
                      Remaining interest:{' '}
                      <strong className="text-ink">
                        {loanPreview.estimatedInterestRemaining
                          ? `≈ ${formatMoney(loanPreview.estimatedInterestRemaining, { currency, locale })}`
                          : 'Add rate % to unlock'}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              {addModal.prefillId && (
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Reason for edit (audit log)</label>
                  <input value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="e.g. Updated from latest bank statement" className="w-full h-10 px-3 rounded-ctrl border border-line bg-surface text-xs text-ink" />
                </div>
              )}
            </>
          )}

          {kind === 'credit_card' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Card name *</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Regalia Gold" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Issuing bank</label>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. HDFC Bank" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Total outstanding balance *</label>
                <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} />
                <p className="text-[11px] text-muted mt-1">Kept strictly separate from statement balance & minimum due.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Statement balance</label>
                  <AmountInput value={amount2} onChange={setAmount2} currencySymbol={sym} placeholder="Optional" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Minimum due</label>
                  <AmountInput value={amount3} onChange={setAmount3} currencySymbol={sym} placeholder="Optional" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Payment due date</label>
                <input type="date" value={date2} onChange={(e) => setDate2(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
              </div>
            </>
          )}

          {kind === 'statement' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Period label</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dec 2026" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Card</label>
                  <select value={cardId} onChange={(e) => setCardId(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    {data.creditCards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Statement balance *</label>
                  <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Minimum due</label>
                  <AmountInput value={amount2} onChange={setAmount2} currencySymbol={sym} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Statement date</label>
                  <input type="date" value={date1} onChange={(e) => setDate1(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Due date</label>
                  <input type="date" value={date2} onChange={(e) => setDate2(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
              </div>
            </>
          )}

          {kind === 'pay_later' && (
            <>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Provider name *</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Amazon Pay Later" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Total outstanding *</label>
                  <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Instalments left</label>
                  <input value={tenure} onChange={(e) => setTenure(e.target.value)} inputMode="numeric" placeholder="e.g. 3" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink tabular-nums" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Monthly instalment</label>
                  <AmountInput value={amount2} onChange={setAmount2} currencySymbol={sym} placeholder="Auto-split if blank" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Next due date</label>
                  <input type="date" value={date2} onChange={(e) => setDate2(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
              </div>
            </>
          )}

          {kind === 'transaction' && (
            <>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-elevated rounded-ctrl border border-line">
                {(['expense', 'income', 'cc_purchase'] as TransactionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTxnType(t);
                      setCategory(
                        t === 'income'
                          ? data.settings.categories.income[0] || 'Salary'
                          : data.settings.categories.expense[0] || 'Groceries'
                      );
                    }}
                    className={`py-2 rounded-[6px] text-xs font-semibold transition ${
                      txnType === t ? 'bg-surface text-ink border border-line' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t === 'cc_purchase' ? 'Card spend' : t === 'income' ? 'Income' : 'Expense'}
                  </button>
                ))}
              </div>
              <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} autoFocus large />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    {(txnType === 'income' ? data.settings.categories.income : data.settings.categories.expense).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Date</label>
                  <input type="date" value={date1} onChange={(e) => setDate1(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Description</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional note" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
              </div>
              {txnType === 'cc_purchase' && data.creditCards.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Credit card</label>
                  <select value={cardId} onChange={(e) => setCardId(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    {data.creditCards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <p className="text-[11px] text-muted mt-1">Counted once as spending. Later bill payments won&apos;t double-count.</p>
                </div>
              )}
              {txnType !== 'cc_purchase' && data.accounts.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Account (adjusts balance)</label>
                  <select value={accId} onChange={(e) => setAccId(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    <option value="">Do not adjust</option>
                    {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              )}
            </>
          )}

          {kind === 'transfer' && (
            <>
              <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} autoFocus large />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">From account</label>
                  <select value={accId} onChange={(e) => setAccId(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">To account</label>
                  <select value={toAccId} onChange={(e) => setToAccId(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              </div>
              <p className="text-xs text-muted">Internal transfers are strictly excluded from income and expense totals.</p>
            </>
          )}

          {kind === 'recurring' && (
            <>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-elevated rounded-ctrl border border-line">
                {(['income', 'expense'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTxnType(t)}
                    className={`py-2 rounded-[6px] text-xs font-semibold ${
                      (txnType === 'income' ? 'income' : 'expense') === t ? 'bg-surface text-ink border border-line' : 'text-muted'
                    }`}
                  >
                    {t === 'income' ? 'Recurring income' : 'Recurring bill'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Name *</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Monthly Salary" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Amount *</label>
                  <AmountInput value={amount} onChange={setAmount} currencySymbol={sym} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Day of month (1–31)</label>
                  <input value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} inputMode="numeric" className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink">
                    {(txnType === 'income' ? data.settings.categories.income : data.settings.categories.expense).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="rounded" />
                Confirmed schedule (unconfirmed items trigger no reminders)
              </label>
            </>
          )}

          {error && <p className="text-xs font-medium text-overdue">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            {!addModal.prefillId && (
              <button
                type="button"
                onClick={() => openAddModal('menu')}
                className="h-11 px-4 rounded-ctrl border border-line bg-surface text-sm font-medium text-muted hover:text-ink"
              >
                Back
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-11 rounded-ctrl bg-water text-white text-sm font-semibold hover:opacity-95 transition"
            >
              Save
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
};
