import Decimal from 'decimal.js';
import type { CurrencyCode } from '../../types/finance';

// Configure high precision decimal arithmetic for financial math
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export function D(value: string | number | Decimal | undefined | null): Decimal {
  if (value instanceof Decimal) return value;
  if (value === undefined || value === null || value === '') return new Decimal(0);
  const cleaned = typeof value === 'string' ? value.replace(/[,\s₹$€£]/g, '') : value;
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return new Decimal(0);
  try {
    const dec = new Decimal(cleaned);
    return dec.isFinite() ? dec : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

export function isValidAmountInput(raw: string): boolean {
  const cleaned = raw.replace(/[,\s₹$€£]/g, '');
  if (cleaned === '') return false;
  return /^\d+(\.\d{1,2})?$/.test(cleaned);
}

export function toMoneyString(value: string | number | Decimal): string {
  return D(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function addMoney(...values: (string | number | Decimal | undefined | null)[]): string {
  return toMoneyString(values.reduce<Decimal>((acc, v) => acc.plus(D(v)), new Decimal(0)));
}

export function subMoney(a: string | number | Decimal, b: string | number | Decimal): string {
  return toMoneyString(D(a).minus(D(b)));
}

export function clampMinZero(value: string | number | Decimal): string {
  const dec = D(value);
  return toMoneyString(dec.isNegative() ? 0 : dec);
}

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export function formatIndianDigits(absNum: string): string {
  const [intPart, decPart] = absNum.split('.');
  if (intPart.length <= 3) return decPart ? `${intPart}.${decPart}` : intPart;
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return decPart ? `${grouped},${last3}.${decPart}` : `${grouped},${last3}`;
}

export interface FormatMoneyOptions {
  currency?: CurrencyCode;
  locale?: string;
  showDecimals?: boolean;
  privacy?: boolean;
  compact?: boolean;
  signed?: boolean;
}

export function formatMoney(
  value: string | number | Decimal | undefined | null,
  options: FormatMoneyOptions = {}
): string {
  const {
    currency = 'INR',
    locale = 'en-IN',
    showDecimals = false,
    privacy = false,
    compact = false,
    signed = false,
  } = options;

  const symbol = CURRENCY_SYMBOL[currency] || '₹';
  if (privacy) return `${symbol}••••`;
  if (value === undefined || value === null || value === '') return 'Not entered';

  const dec = D(value);
  const isNeg = dec.isNegative();
  const abs = dec.abs();

  if (compact) {
    if (currency === 'INR' || locale === 'en-IN') {
      if (abs.gte(10000000)) return `${isNeg ? '−' : signed && abs.gt(0) ? '+' : ''}${symbol}${abs.div(10000000).toFixed(2).replace(/\.?0+$/, '')} Cr`;
      if (abs.gte(100000)) return `${isNeg ? '−' : signed && abs.gt(0) ? '+' : ''}${symbol}${abs.div(100000).toFixed(2).replace(/\.?0+$/, '')} L`;
      if (abs.gte(1000)) return `${isNeg ? '−' : signed && abs.gt(0) ? '+' : ''}${symbol}${abs.div(1000).toFixed(1).replace(/\.0$/, '')}k`;
    } else {
      if (abs.gte(1000000)) return `${isNeg ? '−' : signed && abs.gt(0) ? '+' : ''}${symbol}${abs.div(1000000).toFixed(2).replace(/\.?0+$/, '')}M`;
      if (abs.gte(1000)) return `${isNeg ? '−' : signed && abs.gt(0) ? '+' : ''}${symbol}${abs.div(1000).toFixed(1).replace(/\.0$/, '')}k`;
    }
  }

  const fixed = showDecimals || !abs.mod(1).isZero()
    ? abs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
    : abs.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0);

  const formattedNumber =
    currency === 'INR' || locale === 'en-IN'
      ? formatIndianDigits(fixed)
      : Number(fixed).toLocaleString(locale, {
          minimumFractionDigits: fixed.includes('.') ? 2 : 0,
          maximumFractionDigits: 2,
        });

  const signPrefix = isNeg ? '−' : signed && abs.gt(0) ? '+' : '';
  return `${signPrefix}${symbol}${formattedNumber}`;
}

export function formatInputWithIndianGrouping(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const parts = cleaned.split('.');
  const intOnly = parts[0].replace(/^0+(?=\d)/, '');
  const grouped = formatIndianDigits(intOnly || '0');
  if (parts.length > 1) return `${grouped}.${parts[1].slice(0, 2)}`;
  return grouped;
}
