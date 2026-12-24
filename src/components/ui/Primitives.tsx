import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Clock, Download, Table2, X } from 'lucide-react';
import { formatInputWithIndianGrouping } from '../../lib/finance/money';

export type StatusKind = 'paid' | 'partial' | 'overdue' | 'soon' | 'upcoming' | 'unconfirmed' | 'closed' | 'active';

export const StatusChip: React.FC<{ status: StatusKind; label?: string; className?: string }> = ({
  status,
  label,
  className = '',
}) => {
  const styles: Record<StatusKind, { bg: string; text: string; defaultLabel: string; icon: React.ReactNode }> = {
    paid: {
      bg: 'bg-paid-soft border-paid/25',
      text: 'text-paid',
      defaultLabel: 'Paid',
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
    },
    partial: {
      bg: 'bg-water-soft border-water/25',
      text: 'text-water',
      defaultLabel: 'Partial',
      icon: <Clock className="w-3 h-3 shrink-0" />,
    },
    overdue: {
      bg: 'bg-overdue-soft border-overdue/30',
      text: 'text-overdue',
      defaultLabel: 'Overdue',
      icon: <AlertCircle className="w-3 h-3 shrink-0" />,
    },
    soon: {
      bg: 'bg-sun-soft border-sun/40',
      text: 'text-sun-ink',
      defaultLabel: 'Due soon',
      icon: <Clock className="w-3 h-3 shrink-0" />,
    },
    upcoming: {
      bg: 'bg-elevated border-line',
      text: 'text-muted',
      defaultLabel: 'Upcoming',
      icon: <Clock className="w-3 h-3 shrink-0" />,
    },
    unconfirmed: {
      bg: 'truth-hatched border-line',
      text: 'text-muted',
      defaultLabel: 'Unconfirmed',
      icon: <AlertCircle className="w-3 h-3 shrink-0" />,
    },
    closed: {
      bg: 'bg-paid-soft border-paid/25',
      text: 'text-paid',
      defaultLabel: 'Closed',
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
    },
    active: {
      bg: 'bg-water-soft border-water/25',
      text: 'text-water',
      defaultLabel: 'Active',
      icon: null,
    },
  };

  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold tracking-tight whitespace-nowrap ${s.bg} ${s.text} ${className}`}
    >
      {s.icon}
      <span>{label ?? s.defaultLabel}</span>
    </span>
  );
};

export const ProgressRing: React.FC<{
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
  sublabel?: string;
  celebrate?: boolean;
}> = ({
  percent,
  size = 112,
  stroke = 9,
  color = 'var(--water)',
  label,
  sublabel,
  celebrate = false,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${celebrate ? 'animate-ring-celebrate' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 450ms ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
        <span className="font-display font-bold text-ink tabular-nums" style={{ fontSize: size * 0.2 }}>
          {label ?? `${Math.round(clamped)}%`}
        </span>
        {sublabel && <span className="text-[10px] text-muted mt-0.5">{sublabel}</span>}
      </div>
    </div>
  );
};

interface AmountInputProps {
  value: string;
  onChange: (cleanDecimal: string) => void;
  currencySymbol?: string;
  placeholder?: string;
  autoFocus?: boolean;
  selectOnMount?: boolean;
  large?: boolean;
  id?: string;
  className?: string;
}

export const AmountInput: React.FC<AmountInputProps> = ({
  value,
  onChange,
  currencySymbol = '₹',
  placeholder = '0',
  autoFocus = false,
  selectOnMount = false,
  large = false,
  id,
  className = '',
}) => {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus();
    }
    if (selectOnMount && ref.current) {
      ref.current.select();
    }
  }, [autoFocus, selectOnMount]);

  const display = value ? formatInputWithIndianGrouping(value) : '';

  return (
    <div
      className={`flex items-center gap-2 border border-line bg-surface rounded-ctrl px-3 focus-within:border-water focus-within:ring-2 focus-within:ring-water/20 transition ${
        large ? 'py-3.5 px-4' : 'py-2.5'
      } ${className}`}
    >
      <span className={`font-semibold text-muted select-none ${large ? 'text-2xl' : 'text-base'}`}>
        {currencySymbol}
      </span>
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="decimal"
        value={display}
        placeholder={placeholder}
        onChange={(e) => {
          const clean = e.target.value.replace(/[^0-9.]/g, '');
          const parts = clean.split('.');
          const normalized = parts.length > 1 ? `${parts[0]}.${parts[1].slice(0, 2)}` : parts[0];
          onChange(normalized);
        }}
        className={`w-full bg-transparent outline-none tabular-nums font-semibold text-ink placeholder:text-muted/50 ${
          large ? 'text-3xl font-display tracking-tight' : 'text-base'
        }`}
      />
    </div>
  );
};

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
  variant?: 'modal' | 'drawer';
}

export const Sheet: React.FC<SheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false,
  variant = 'modal',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 animate-fade"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0 bg-[#050818]/55 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative z-10 w-full bg-surface border border-line flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden animate-sheet ${
          variant === 'drawer'
            ? 'sm:fixed sm:right-0 sm:top-0 sm:bottom-0 sm:h-screen sm:max-h-screen sm:rounded-l-sheet sm:rounded-r-none sm:w-[440px] sm:max-w-[94vw] rounded-t-sheet'
            : `rounded-t-sheet sm:rounded-panel ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`
        }`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3.5 border-b border-line shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-ink truncate">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 -mr-2 -mt-1 inline-flex items-center justify-center rounded-ctrl text-muted hover:text-ink hover:bg-elevated transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 pb-safe flex-1">{children}</div>
      </div>
    </div>
  );
};

interface ChartFrameProps {
  title: string;
  period?: string;
  badge?: string;
  children: React.ReactNode;
  tableView?: React.ReactNode;
  onExportCSV?: () => void;
  legend?: { label: string; color: string; style?: 'solid' | 'dashed' | 'dotted' | 'hatched' }[];
  actions?: React.ReactNode;
  className?: string;
}

export const ChartFrame: React.FC<ChartFrameProps> = ({
  title,
  period,
  badge,
  children,
  tableView,
  onExportCSV,
  legend,
  actions,
  className = '',
}) => {
  const [showTable, setShowTable] = React.useState(false);

  return (
    <section className={`py-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-base sm:text-lg font-semibold text-ink">{title}</h3>
            {badge && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-elevated border border-line text-muted">
                {badge}
              </span>
            )}
          </div>
          {period && <p className="text-xs text-muted mt-0.5">{period}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {actions}
          {tableView && (
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className={`h-8 px-2.5 rounded-ctrl border text-xs font-medium inline-flex items-center gap-1.5 transition ${
                showTable
                  ? 'border-water bg-water-soft text-water'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{showTable ? 'Chart' : 'Table'}</span>
            </button>
          )}
          {onExportCSV && (
            <button
              type="button"
              onClick={onExportCSV}
              title="Export CSV"
              className="h-8 px-2.5 rounded-ctrl border border-line bg-surface text-muted hover:text-ink text-xs font-medium inline-flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          )}
        </div>
      </div>

      {showTable && tableView ? (
        <div className="overflow-x-auto border border-line rounded-panel bg-surface">{tableView}</div>
      ) : (
        <div>{children}</div>
      )}

      {legend && legend.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-[11px] text-muted">
          {legend.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              {item.style === 'dashed' ? (
                <span className="w-4 border-t-2 border-dashed" style={{ borderColor: item.color }} />
              ) : item.style === 'dotted' ? (
                <span className="w-4 border-t-2 border-dotted" style={{ borderColor: item.color }} />
              ) : item.style === 'hatched' ? (
                <span className="w-3.5 h-2.5 rounded-sm border border-line truth-hatched" />
              ) : (
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              )}
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
};

export interface ToastMessage {
  id: string;
  text: string;
  subtext?: string;
  kind?: 'success' | 'info' | 'error';
  onUndo?: () => void;
}

export const ToastBar: React.FC<{ toast: ToastMessage | null; onDismiss: () => void }> = ({
  toast,
  onDismiss,
}) => {
  if (!toast) return null;
  return (
    <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] animate-sheet no-print">
      <div
        className={`flex items-center gap-3 px-4 py-3 rounded-panel border shadow-sm ${
          toast.kind === 'error'
            ? 'bg-overdue-soft border-overdue/40 text-overdue'
            : 'bg-ink text-surface border-ink'
        }`}
      >
        <div className="min-w-0">
          <p className="text-sm font-medium leading-tight">{toast.text}</p>
          {toast.subtext && <p className="text-xs opacity-75 mt-0.5">{toast.subtext}</p>}
        </div>
        {toast.onUndo && (
          <button
            type="button"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
            className="text-xs font-bold underline underline-offset-2 shrink-0 px-1.5 py-1 hover:opacity-80"
          >
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="opacity-70 hover:opacity-100 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
