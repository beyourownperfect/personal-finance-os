import React, { useState } from 'react';
import type { CurrencyCode, TruthKind } from '../../types/finance';
import { formatMoney } from '../../lib/finance/money';

interface MoneyTextProps {
  value: string | number | null | undefined;
  kind?: TruthKind;
  currency?: CurrencyCode;
  locale?: string;
  privacy?: boolean;
  compact?: boolean;
  showDecimals?: boolean;
  signed?: boolean;
  className?: string;
  assumptions?: string[];
  onAddUnknown?: () => void;
  showKindTag?: boolean;
}

/**
 * Truth-grammar-aware monetary display component.
 * Never shows ₹0 for unknown values; prefixes ≈ for estimate/forecast;
 * renders scenario in violet; masks cleanly in privacy mode.
 */
export const MoneyText: React.FC<MoneyTextProps> = ({
  value,
  kind = 'actual',
  currency = 'INR',
  locale = 'en-IN',
  privacy = false,
  compact = false,
  showDecimals = false,
  signed = false,
  className = '',
  assumptions,
  onAddUnknown,
  showKindTag = false,
}) => {
  const [showTip, setShowTip] = useState(false);

  if (value === undefined || value === null || value === '') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-muted text-[0.9em] ${className}`}>
        <span>Not entered</span>
        {onAddUnknown && (
          <button
            type="button"
            onClick={onAddUnknown}
            className="text-water underline underline-offset-2 font-medium hover:opacity-80"
          >
            Add
          </button>
        )}
      </span>
    );
  }

  const formatted = formatMoney(value, { currency, locale, privacy, compact, showDecimals, signed });
  const prefix = kind === 'estimate' || kind === 'forecast' ? '≈ ' : '';
  const colorClass = kind === 'scenario' ? 'text-scenario' : '';

  return (
    <span className={`relative inline-flex items-center gap-1.5 tabular-nums ${colorClass} ${className}`}>
      <span className="whitespace-nowrap">
        {prefix}
        {formatted}
      </span>

      {(showKindTag || (kind === 'estimate' && assumptions?.length)) && (
        <button
          type="button"
          onClick={() => assumptions?.length && setShowTip((v) => !v)}
          title={assumptions?.join(' · ') || kind}
          className={`text-[10px] leading-none uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded ${
            kind === 'estimate'
              ? 'truth-hatched border border-line text-muted'
              : kind === 'forecast'
                ? 'border border-dashed border-water/60 text-water'
                : kind === 'scenario'
                  ? 'border border-dotted border-scenario text-scenario bg-scenario-soft'
                  : 'bg-elevated text-muted'
          }`}
        >
          {kind}
        </button>
      )}

      {showTip && assumptions && assumptions.length > 0 && (
        <span
          role="tooltip"
          onClick={() => setShowTip(false)}
          className="absolute z-40 left-0 top-full mt-1.5 w-64 p-3 rounded-panel bg-surface border border-line text-xs text-ink font-normal shadow-sm cursor-pointer"
        >
          <span className="block font-semibold mb-1 text-ink">Estimate assumptions</span>
          {assumptions.map((a, idx) => (
            <span key={idx} className="block text-muted mb-0.5">
              • {a}
            </span>
          ))}
        </span>
      )}
    </span>
  );
};
