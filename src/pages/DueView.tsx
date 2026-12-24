import React, { useMemo, useState } from 'react';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, List } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { buildDueItems, calculateRunway } from '../lib/finance/engine';
import {
  buildCalendarGrid,
  dueDateForMonth,
  formatFullMonthYear,
  formatShortDate,
  monthKey,
  shiftMonthKey,
} from '../lib/dates';
import { addMoney, D, formatMoney } from '../lib/finance/money';
import { Waterline } from '../components/charts/Waterline';
import { CashTrailRow } from '../components/charts/Visuals';

export const DueView: React.FC = () => {
  const { data, today, openRecordPayment, setOverlay } = useFinance();
  const [selectedYm, setSelectedYm] = useState(() => monthKey(today));
  const [mode, setMode] = useState<'list' | 'calendar'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'calendar'
  );
  const [selectedDate, setSelectedDate] = useState(today);

  const currency = data.settings.currency;
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const dues = useMemo(
    () => buildDueItems(data, `${selectedYm}-01`, dueDateForMonth(selectedYm, 31), today),
    [data, selectedYm, today]
  );

  const runway = useMemo(() => calculateRunway(data, today, 30), [data, today]);

  const summary = useMemo(() => {
    const payable = addMoney(...dues.map((d) => d.expectedAmount));
    const paid = addMoney(...dues.map((d) => d.paidAmount));
    const remaining = addMoney(...dues.filter((d) => d.status !== 'paid').map((d) => d.remainingAmount));
    const overdue = addMoney(...dues.filter((d) => d.status === 'overdue').map((d) => d.remainingAmount));
    return { payable, paid, remaining, overdue };
  }, [dues]);

  const grouped = useMemo(
    () => ({
      overdue: dues.filter((d) => d.status === 'overdue'),
      week: dues.filter((d) => d.status === 'soon' || (d.status === 'partial' && d.daysFromToday <= 7)),
      later: dues.filter((d) => d.status === 'upcoming' || (d.status === 'partial' && d.daysFromToday > 7)),
      paid: dues.filter((d) => d.status === 'paid'),
    }),
    [dues]
  );

  const grid = useMemo(() => buildCalendarGrid(selectedYm), [selectedYm]);
  const dayDues = useMemo(() => dues.filter((d) => d.dueDate === selectedDate), [dues, selectedDate]);

  const openLiability = (d: typeof dues[number]) => {
    if (d.liabilityKind === 'loan') setOverlay({ type: 'loan_detail', id: d.liabilityId });
    else if (d.liabilityKind === 'credit_card') setOverlay({ type: 'card_detail', id: d.liabilityId });
    else if (d.liabilityKind === 'pay_later') setOverlay({ type: 'paylater_detail', id: d.liabilityId });
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Month switcher & List/Calendar toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-ctrl border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setSelectedYm((m) => shiftMonthKey(m, -1))}
            className="w-8 h-8 inline-flex items-center justify-center rounded text-muted hover:text-ink hover:bg-elevated"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-display font-semibold text-sm text-ink px-3 min-w-[130px] text-center">
            {formatFullMonthYear(selectedYm)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedYm((m) => shiftMonthKey(m, 1))}
            className="w-8 h-8 inline-flex items-center justify-center rounded text-muted hover:text-ink hover:bg-elevated"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="inline-flex rounded-ctrl border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setMode('list')}
            className={`px-3 h-8 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              mode === 'list' ? 'bg-water text-white' : 'text-muted hover:text-ink'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setMode('calendar')}
            className={`px-3 h-8 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              mode === 'calendar' ? 'bg-water text-white' : 'text-muted hover:text-ink'
            }`}
          >
            <CalIcon className="w-3.5 h-3.5" />
            Calendar
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-3.5 border-y border-line">
        <div>
          <span className="block text-xs text-muted">Total payable</span>
          <span className="font-display text-2xl font-bold text-ink tabular-nums">
            {formatMoney(summary.payable, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Paid</span>
          <span className="font-display text-2xl font-bold text-paid tabular-nums">
            {formatMoney(summary.paid, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Remaining</span>
          <span className="font-display text-2xl font-bold text-water tabular-nums">
            {formatMoney(summary.remaining, { currency, locale, privacy })}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted">Overdue</span>
          <span className={`font-display text-2xl font-bold tabular-nums ${D(summary.overdue).gt(0) ? 'text-overdue' : 'text-muted'}`}>
            {formatMoney(summary.overdue, { currency, locale, privacy })}
          </span>
        </div>
      </div>

      {/* Waterline context */}
      <Waterline
        runway={runway}
        currency={currency}
        locale={locale}
        privacy={privacy}
        height={185}
        onSelectDay={(pt) => {
          setSelectedDate(pt.date);
          setSelectedYm(monthKey(pt.date));
          setMode('calendar');
        }}
      />

      {mode === 'list' ? (
        <div className="space-y-6">
          {(
            [
              { key: 'overdue', title: 'Overdue', items: grouped.overdue, tone: 'text-overdue' },
              { key: 'week', title: 'Due within 7 days', items: grouped.week, tone: 'text-sun-ink' },
              { key: 'later', title: 'Later this month', items: grouped.later, tone: 'text-ink' },
              { key: 'paid', title: 'Paid', items: grouped.paid, tone: 'text-paid' },
            ] as const
          ).map((g) =>
            g.items.length === 0 ? null : (
              <section key={g.key}>
                <h3 className={`font-display text-sm font-bold uppercase tracking-wider mb-2 ${g.tone}`}>
                  {g.title} ({g.items.length})
                </h3>
                <div className="border-t border-line">
                  {g.items.map((item) => (
                    <CashTrailRow
                      key={item.id}
                      item={item}
                      today={today}
                      currency={currency}
                      locale={locale}
                      privacy={privacy}
                      onRecord={(d) => openRecordPayment({ dueItem: d })}
                      onOpenLiability={openLiability}
                    />
                  ))}
                </div>
              </section>
            )
          )}
          {dues.length === 0 && (
            <p className="text-sm text-muted py-10 text-center">No scheduled dues in {formatFullMonthYear(selectedYm)}.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Calendar grid (8 col) */}
          <div className="lg:col-span-8 rounded-panel border border-line bg-surface overflow-hidden">
            <div className="grid grid-cols-7 border-b border-line bg-elevated/60">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {grid.map((cell) => {
                const items = dues.filter((x) => x.dueDate === cell.date);
                const total = items.reduce((acc, x) => acc.plus(D(x.status === 'paid' ? x.paidAmount : x.remainingAmount)), D(0));
                const isSelected = cell.date === selectedDate;
                const isToday = cell.date === today;

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    className={`min-h-[76px] sm:min-h-[88px] p-1.5 sm:p-2 border-b border-r border-line text-left flex flex-col justify-between transition ${
                      !cell.inMonth ? 'opacity-35 bg-elevated/30' : 'hover:bg-elevated/60'
                    } ${isSelected ? 'ring-2 ring-inset ring-water bg-water-soft/40' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-semibold tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-full ${
                          isToday ? 'bg-deep text-white' : 'text-ink'
                        }`}
                      >
                        {Number(cell.date.slice(8, 10))}
                      </span>
                      {items.length > 0 && (
                        <div className="flex gap-1">
                          {items.slice(0, 3).map((it) => (
                            <span
                              key={it.id}
                              className="w-2 h-2 rounded-full"
                              style={{
                                backgroundColor:
                                  it.status === 'paid'
                                    ? 'var(--paid)'
                                    : it.status === 'overdue'
                                      ? 'var(--overdue)'
                                      : it.status === 'soon'
                                        ? 'var(--sun)'
                                        : 'var(--water)',
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {items.length > 0 && (
                      <span className="text-[10px] sm:text-[11px] font-semibold tabular-nums text-ink truncate">
                        {formatMoney(total, { currency, locale, privacy, compact: true })}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected day panel (4 col) */}
          <div className="lg:col-span-4 rounded-panel border border-line bg-surface p-4 self-start">
            <h3 className="font-display text-base font-bold text-ink">
              {selectedDate === today ? 'Today · ' : ''}
              {formatShortDate(selectedDate)}
            </h3>
            <p className="text-xs text-muted mt-0.5 mb-3">
              {dayDues.length === 0 ? 'Nothing scheduled.' : `${dayDues.length} item${dayDues.length > 1 ? 's' : ''}`}
            </p>
            <div className="border-t border-line">
              {dayDues.map((item) => (
                <CashTrailRow
                  key={item.id}
                  item={item}
                  today={today}
                  currency={currency}
                  locale={locale}
                  privacy={privacy}
                  onRecord={(d) => openRecordPayment({ dueItem: d })}
                  onOpenLiability={openLiability}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
