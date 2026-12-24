import React, { useRef } from 'react';
import {
  CalendarClock,
  CreditCard,
  Landmark,
  ReceiptIndianRupee,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useFinance, type AddModalKind } from '../context/FinanceContext';

const STARTERS: { kind: AddModalKind; title: string; hint: string; icon: React.ReactNode }[] = [
  { kind: 'account', title: 'Bank or cash', hint: 'Current balances & savings', icon: <Landmark className="w-5 h-5" /> },
  { kind: 'loan', title: 'Loan', hint: 'EMIs, balance, closure date', icon: <ReceiptIndianRupee className="w-5 h-5" /> },
  { kind: 'credit_card', title: 'Credit card', hint: 'Statement & minimum due', icon: <CreditCard className="w-5 h-5" /> },
  { kind: 'pay_later', title: 'Pay later', hint: 'Amazon Pay Later & splits', icon: <ShoppingBag className="w-5 h-5" /> },
  { kind: 'recurring', title: 'Income', hint: 'Salary or recurring credit', icon: <TrendingUp className="w-5 h-5" /> },
  { kind: 'recurring', title: 'Recurring bill', hint: 'Rent, utilities, subscriptions', icon: <CalendarClock className="w-5 h-5" /> },
];

export const FirstRunView: React.FC = () => {
  const { openAddModal, loadDemoSample, replaceAppData, showToast, setOverlay } = useFinance();
  const fileRef = useRef<HTMLInputElement>(null);

  const handleRestore = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const appData = parsed?.data ?? parsed;
        if (appData?.version) {
          replaceAppData(appData, `Restored from ${file.name}`);
        } else {
          showToast({ text: 'Invalid backup file', subtext: 'Choose a JSON backup exported from Finance OS.', kind: 'error' });
        }
      } catch {
        showToast({ text: 'Could not read backup', subtext: 'Ensure this is an unencrypted JSON backup (or unlock encrypted backups in Settings).', kind: 'error' });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-[82vh] flex flex-col items-center justify-center px-4 py-12 max-w-2xl mx-auto">
      {/* Mark */}
      <div className="w-12 h-12 rounded-2xl bg-deep flex items-center justify-center mb-6">
        <svg viewBox="0 0 64 64" className="w-8 h-8" fill="none">
          <path d="M8 38 C20 30, 32 30, 42 36 C50 41, 56 40, 60 34 L60 54 L8 54 Z" fill="#6278FF" />
          <circle cx="44" cy="21" r="7" fill="#F6AA1C" />
        </svg>
      </div>

      <h1 className="font-display text-3xl sm:text-5xl font-bold text-ink text-center leading-tight">
        Every rupee has a date.
      </h1>
      <p className="text-sm sm:text-base text-muted text-center mt-3 max-w-md">
        No empty templates, no AI guesswork, no bank logins required. What would you like to add first?
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-8">
        {STARTERS.map((s) => (
          <button
            key={s.title}
            type="button"
            onClick={() => openAddModal(s.kind)}
            className="flex items-center gap-3.5 p-4 rounded-panel border border-line bg-surface hover:border-water hover:bg-water-soft/40 text-left transition touch-target group"
          >
            <span className="w-11 h-11 rounded-ctrl bg-elevated text-water group-hover:bg-water group-hover:text-white flex items-center justify-center shrink-0 transition">
              {s.icon}
            </span>
            <div>
              <span className="block font-display font-semibold text-base text-ink">{s.title}</span>
              <span className="block text-xs text-muted">{s.hint}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 mt-8 text-xs">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-muted hover:text-ink font-medium underline underline-offset-4"
        >
          <Upload className="w-3.5 h-3.5" />
          Restore from backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => handleRestore(e.target.files?.[0])}
        />

        <span className="text-line">·</span>

        <button
          type="button"
          onClick={() => setOverlay({ type: 'sync' })}
          className="inline-flex items-center gap-1.5 text-water font-semibold hover:opacity-80 underline underline-offset-4"
        >
          Sign in to sync
        </button>

        <span className="text-line">·</span>

        <button
          type="button"
          onClick={loadDemoSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line bg-surface text-water font-semibold hover:bg-water-soft transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Explore with sample data
        </button>
      </div>
      <p className="text-[11px] text-muted mt-3 text-center">
        Sample data is clearly labelled and can be wiped in one click from Settings.
      </p>
    </div>
  );
};
