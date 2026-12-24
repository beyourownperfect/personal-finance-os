import React, { useMemo, useState } from 'react';
import type { CurrencyCode, Loan } from '../../types/finance';
import type { MeltSeriesMonth } from '../../lib/finance/engine';
import { formatMonthYear } from '../../lib/dates';
import { D, formatMoney } from '../../lib/finance/money';

const LOAN_COLORS = ['#2A41E8', '#0A7A5F', '#4E62F5', '#2759A8', '#733EC7', '#8F6A0A'];

interface MeltChartProps {
  baseMonths: MeltSeriesMonth[];
  scenarioMonths?: MeltSeriesMonth[];
  loans: Loan[];
  currency: CurrencyCode;
  locale: string;
  privacy: boolean;
  height?: number;
}

/**
 * SIGNATURE VISUAL: The Melt Chart
 * Stacked loan balances draining smoothly to zero, with optional dotted violet
 * Scenario overlay line (Truth Grammar: Scenario = dotted violet).
 */
export const MeltChart: React.FC<MeltChartProps> = ({
  baseMonths,
  scenarioMonths,
  loans,
  currency,
  locale,
  privacy,
  height = 230,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const activeLoans = loans.filter((l) => l.status === 'active' && l.currentOutstanding && D(l.currentOutstanding).gt(0));

  const W = 720;
  const H = height;
  const padL = 62;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const { maxVal, xAt, yAt, stacks, scenarioPath } = useMemo(() => {
    const maxBase = Math.max(1000, ...baseMonths.map((m) => D(m.total).toNumber()));
    const maxScn = scenarioMonths ? Math.max(0, ...scenarioMonths.map((m) => D(m.total).toNumber())) : 0;
    const maxVal = Math.max(maxBase, maxScn) * 1.08;
    const denom = Math.max(1, baseMonths.length - 1);
    const xAt = (i: number) => padL + (i / denom) * plotW;
    const yAt = (v: number) => padT + (1 - v / (maxVal || 1)) * plotH;

    // Stacked areas per loan
    const stacks = activeLoans.map((loan, loanIdx) => {
      const topPts: string[] = [];
      const botPts: string[] = [];
      for (let i = 0; i < baseMonths.length; i++) {
        let lower = 0;
        for (let k = 0; k < loanIdx; k++) {
          lower += D(baseMonths[i].byLoan[activeLoans[k].id]).toNumber();
        }
        const upper = lower + D(baseMonths[i].byLoan[loan.id]).toNumber();
        topPts.push(`${xAt(i).toFixed(1)},${yAt(upper).toFixed(1)}`);
        botPts.unshift(`${xAt(i).toFixed(1)},${yAt(lower).toFixed(1)}`);
      }
      return {
        loan,
        color: LOAN_COLORS[loanIdx % LOAN_COLORS.length],
        path: `M ${topPts.join(' L ')} L ${botPts.join(' L ')} Z`,
      };
    });

    let scenarioPath = '';
    if (scenarioMonths && scenarioMonths.length > 0) {
      const pts = scenarioMonths
        .slice(0, baseMonths.length)
        .map((m, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(D(m.total).toNumber()).toFixed(1)}`);
      scenarioPath = pts.join(' ');
    }

    return { maxVal, xAt, yAt, stacks, scenarioPath };
  }, [baseMonths, scenarioMonths, activeLoans, plotW, plotH, padL, padT]);

  if (baseMonths.length === 0 || activeLoans.length === 0) {
    return <p className="text-sm text-muted py-6">No active loan balances to project.</p>;
  }

  const active = hoverIdx !== null ? baseMonths[hoverIdx] : null;
  const activeScn = hoverIdx !== null && scenarioMonths ? scenarioMonths[hoverIdx] : null;

  const yTicks = [0, maxVal * 0.5, maxVal];
  const xIdxs = [0, Math.floor((baseMonths.length - 1) / 3), Math.floor(((baseMonths.length - 1) * 2) / 3), baseMonths.length - 1];

  return (
    <div className="select-none">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2 min-h-[22px] text-xs">
        {active ? (
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-semibold text-ink">{formatMonthYear(active.ym)}</span>
            <span className="text-water font-semibold tabular-nums">
              Current ≈ {formatMoney(active.total, { currency, locale, privacy })}
            </span>
            {activeScn && (
              <span className="text-scenario font-semibold tabular-nums">
                Scenario ≈ {formatMoney(activeScn.total, { currency, locale, privacy })}
              </span>
            )}
          </div>
        ) : (
          <span className="text-muted">Projected balance draining to zero (hover any month).</span>
        )}
      </div>

      <div className="rounded-panel border border-line bg-surface overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block cursor-crosshair"
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const idx = Math.round(((relX - padL) / plotW) * (baseMonths.length - 1));
            setHoverIdx(Math.max(0, Math.min(baseMonths.length - 1, idx)));
          }}
          onPointerLeave={() => setHoverIdx(null)}
        >
          {yTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={padL}
                y1={yAt(t)}
                x2={W - padR}
                y2={yAt(t)}
                stroke="var(--line)"
                strokeDasharray={t === 0 ? undefined : '2 4'}
              />
              <text x={padL - 8} y={yAt(t) + 4} textAnchor="end" fontSize="10.5" fill="var(--muted)" className="tabular-nums">
                {formatMoney(t, { currency, locale, privacy, compact: true })}
              </text>
            </g>
          ))}

          {stacks.map((s) => (
            <path key={s.loan.id} d={s.path} fill={s.color} fillOpacity="0.24" stroke={s.color} strokeWidth="1.2" />
          ))}

          {scenarioPath && (
            <path
              d={scenarioPath}
              fill="none"
              stroke="var(--scenario)"
              strokeWidth="2.8"
              strokeDasharray="3 5"
              strokeLinecap="round"
            />
          )}

          {hoverIdx !== null && (
            <line
              x1={xAt(hoverIdx)}
              y1={padT}
              x2={xAt(hoverIdx)}
              y2={H - padB}
              stroke="var(--ink)"
              strokeOpacity="0.4"
              strokeDasharray="3 3"
            />
          )}

          {Array.from(new Set(xIdxs)).map((idx) => (
            <text
              key={idx}
              x={xAt(idx)}
              y={H - 10}
              textAnchor={idx === 0 ? 'start' : idx === baseMonths.length - 1 ? 'end' : 'middle'}
              fontSize="10.5"
              fill="var(--muted)"
            >
              {formatMonthYear(baseMonths[idx].ym)}
            </text>
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2.5 text-[11px] text-muted">
        {stacks.map((s) => (
          <span key={s.loan.id} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color, opacity: 0.75 }} />
            <span>{s.loan.name}</span>
          </span>
        ))}
        {scenarioPath && (
          <span className="inline-flex items-center gap-1.5 text-scenario font-medium">
            <span className="w-4 border-t-2 border-dotted border-scenario" />
            <span>Scenario (not saved to records)</span>
          </span>
        )}
      </div>
    </div>
  );
};
