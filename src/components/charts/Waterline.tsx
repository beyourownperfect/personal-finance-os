import React, { useMemo, useRef, useState } from 'react';
import type { CurrencyCode, RunwaySummary, WaterlinePoint } from '../../types/finance';
import { formatShortDate } from '../../lib/dates';
import { D, formatMoney } from '../../lib/finance/money';

interface WaterlineProps {
  runway: RunwaySummary;
  currency: CurrencyCode;
  locale: string;
  privacy: boolean;
  height?: number;
  compact?: boolean;
  onSelectDay?: (point: WaterlinePoint) => void;
  title?: string;
}

/**
 * SIGNATURE VISUAL: The Waterline Runway
 * Combines Idea 2's poetic body of water stepping down at each due payment
 * with Sun markers sized by amount AND Idea 1's Runway block hints,
 * shortfall hatched shading, truth grammar (solid today / dashed forecast),
 * and smooth interactive scrubbing cursor!
 */
export const Waterline: React.FC<WaterlineProps> = ({
  runway,
  currency,
  locale,
  privacy,
  height = 240,
  compact = false,
  onSelectDay,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = runway.points;
  const W = 800;
  const H = compact ? 180 : height;
  const padL = compact ? 8 : 66;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const { minVal, maxVal, maxOutflow, xAt, yAt, zeroY, areaPath, stepLinePath, futureLinePath } = useMemo(() => {
    if (points.length === 0) {
      return {
        minVal: 0,
        maxVal: 100,
        maxOutflow: 1,
        xAt: () => padL,
        yAt: () => padT + plotH / 2,
        zeroY: padT + plotH,
        areaPath: '',
        stepLinePath: '',
        futureLinePath: '',
      };
    }

    const bals = points.map((p) => D(p.balance).toNumber());
    const open0 = D(points[0].openingBalance).toNumber();
    const rawMin = Math.min(0, ...bals, open0);
    const rawMax = Math.max(1000, ...bals, open0);
    const span = Math.max(1000, rawMax - rawMin);
    const minVal = rawMin < 0 ? rawMin - span * 0.14 : 0;
    const maxVal = rawMax + span * 0.12;
    const maxOutflow = Math.max(1, ...points.map((p) => D(p.outflow).toNumber()));

    const denom = Math.max(1, points.length - 1);
    const xAt = (i: number) => padL + (i / denom) * plotW;
    const yAt = (v: number) => padT + (1 - (v - minVal) / (maxVal - minVal || 1)) * plotH;
    const zeroY = yAt(0);

    // Step path: cash literally steps down on each payment date and rises on income date
    let stepD = `M ${xAt(0).toFixed(1)} ${yAt(open0).toFixed(1)}`;
    for (let i = 0; i < points.length; i++) {
      const x = xAt(i);
      const y = yAt(bals[i]);
      if (i > 0) {
        stepD += ` L ${x.toFixed(1)} ${yAt(bals[i - 1]).toFixed(1)}`;
      }
      stepD += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }

    const areaD = `${stepD} L ${xAt(points.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${xAt(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;

    return {
      minVal,
      maxVal,
      maxOutflow,
      xAt,
      yAt,
      zeroY,
      areaPath: areaD,
      stepLinePath: `M ${xAt(0).toFixed(1)} ${yAt(open0).toFixed(1)} L ${xAt(0).toFixed(1)} ${yAt(bals[0]).toFixed(1)}`,
      futureLinePath: stepD,
    };
  }, [points, plotW, plotH, padL, padT]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || points.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(padL, Math.min(W - padR, relX));
    const idx = Math.round(((clamped - padL) / plotW) * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const activeX = hoverIdx !== null ? xAt(hoverIdx) : 0;

  // Build crisp Y ticks
  const yTicks = useMemo(() => {
    if (compact) return [];
    const steps = 3;
    const arr: number[] = [];
    for (let i = 0; i <= steps; i++) {
      arr.push(minVal + ((maxVal - minVal) * i) / steps);
    }
    return arr;
  }, [minVal, maxVal, compact]);

  // X tick labels every ~5-7 days
  const xTickIndices = useMemo(() => {
    if (points.length <= 1) return [0];
    const target = compact ? 4 : 6;
    const step = Math.max(1, Math.floor((points.length - 1) / (target - 1)));
    const idxs: number[] = [];
    for (let i = 0; i < points.length; i += step) idxs.push(i);
    if (idxs[idxs.length - 1] !== points.length - 1) idxs.push(points.length - 1);
    return idxs;
  }, [points.length, compact]);

  const clipId = useMemo(() => `wl-clip-${Math.random().toString(36).slice(2, 7)}`, []);

  if (points.length === 0) return null;

  return (
    <div className="relative select-none w-full">
      {/* Live Scrub Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2 min-h-[26px]">
        {activePoint ? (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm animate-fade">
            <span className="font-display font-semibold text-ink">
              {hoverIdx === 0 ? 'Today' : formatShortDate(activePoint.date)}
            </span>
            <span className="tabular-nums font-semibold text-water">
              {hoverIdx === 0 ? '' : '≈ '}
              {formatMoney(activePoint.balance, { currency, locale, privacy })}
            </span>
            {D(activePoint.inflow).gt(0) && (
              <span className="text-xs font-medium text-paid tabular-nums">
                +{formatMoney(activePoint.inflow, { currency, locale, privacy })} in
              </span>
            )}
            {D(activePoint.outflow).gt(0) && (
              <span className="text-xs font-medium text-sun-ink tabular-nums">
                −{formatMoney(activePoint.outflow, { currency, locale, privacy })} due
              </span>
            )}
            {activePoint.isShortfall && (
              <span className="text-xs font-semibold text-overdue">
                Shortfall {formatMoney(activePoint.shortfallAmount, { currency, locale, privacy })}
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span>Scrub or hover across days to read your projected cash level.</span>
            {runway.firstShortfallDate && (
              <span className="inline-flex items-center gap-1 font-semibold text-overdue">
                Shortfall on {formatShortDate(runway.firstShortfallDate)} (
                {formatMoney(runway.firstShortfallAmount, { currency, locale, privacy })})
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bespoke Waterline SVG */}
      <div className="relative rounded-panel border border-line bg-surface overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block cursor-crosshair touch-none"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
          onClick={() => {
            if (activePoint && onSelectDay) onSelectDay(activePoint);
          }}
        >
          <defs>
            <linearGradient id={`${clipId}-water`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--water)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--deep)" stopOpacity="0.06" />
            </linearGradient>
            <pattern
              id={`${clipId}-shortfall`}
              width="8"
              height="8"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="8" stroke="var(--overdue)" strokeWidth="2.5" strokeOpacity="0.35" />
            </pattern>
            <clipPath id={`${clipId}-above`}>
              <rect x={padL} y={0} width={plotW} height={Math.max(0, zeroY)} />
            </clipPath>
            <clipPath id={`${clipId}-below`}>
              <rect x={padL} y={zeroY} width={plotW} height={Math.max(0, H - zeroY)} />
            </clipPath>
          </defs>

          {/* Horizontal hairline grid & Y labels */}
          {yTicks.map((t, i) => {
            const y = yAt(t);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="var(--line)"
                  strokeWidth="1"
                  strokeDasharray={t === 0 ? undefined : '2 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="var(--muted)"
                  className="tabular-nums"
                >
                  {formatMoney(t, { currency, locale, privacy, compact: true })}
                </text>
              </g>
            );
          })}

          {/* Water body above ₹0 */}
          <path d={areaPath} fill={`url(#${clipId}-water)`} clipPath={`url(#${clipId}-above)`} />

          {/* Shortfall hatched water below ₹0 */}
          {minVal < 0 && (
            <>
              <rect
                x={padL}
                y={zeroY}
                width={plotW}
                height={Math.max(0, H - padB - zeroY)}
                fill="var(--overdue)"
                fillOpacity="0.06"
              />
              <path d={areaPath} fill={`url(#${clipId}-shortfall)`} clipPath={`url(#${clipId}-below)`} />
              <line
                x1={padL}
                y1={zeroY}
                x2={W - padR}
                y2={zeroY}
                stroke="var(--overdue)"
                strokeWidth="1.5"
              />
            </>
          )}

          {/* Runway block hints along zero line for every due outflow */}
          {points.map((p, i) => {
            const out = D(p.outflow).toNumber();
            if (out <= 0) return null;
            const barH = Math.max(8, Math.min(plotH * 0.42, (out / maxOutflow) * plotH * 0.36));
            const x = xAt(i);
            const hasOverdue = p.dues.some((d) => d.status === 'overdue');
            const hasSoon = p.dues.some((d) => d.status === 'soon');
            const color = hasOverdue
              ? 'var(--overdue)'
              : hasSoon
                ? 'var(--sun)'
                : 'var(--water)';
            return (
              <rect
                key={`blk-${p.date}`}
                x={x - (compact ? 3 : 4.5)}
                y={zeroY - barH}
                width={compact ? 6 : 9}
                height={barH}
                rx={2.5}
                fill={color}
                fillOpacity={hoverIdx === i ? 0.55 : 0.2}
              />
            );
          })}

          {/* Forecast waterline step path (dashed per Truth Grammar) */}
          <path
            d={futureLinePath}
            fill="none"
            stroke="var(--water)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeDasharray="6 4"
          />

          {/* Actual segment for Today (solid) */}
          <path
            d={stepLinePath}
            fill="none"
            stroke="var(--deep)"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Income upward markers */}
          {points.map((p, i) => {
            if (D(p.inflow).lte(0)) return null;
            const x = xAt(i);
            const y = yAt(D(p.balance).toNumber());
            return (
              <g key={`inc-${p.date}`}>
                <circle cx={x} cy={y} r="6" fill="var(--surface)" stroke="var(--paid)" strokeWidth="2.5" />
                <path
                  d={`M ${x} ${y - 16} L ${x - 4} ${y - 10} L ${x + 4} ${y - 10} Z`}
                  fill="var(--paid)"
                />
              </g>
            );
          })}

          {/* Sun markers sized by due amount */}
          {points.map((p, i) => {
            const out = D(p.outflow).toNumber();
            if (out <= 0) return null;
            const x = xAt(i);
            const y = yAt(D(p.balance).toNumber());
            const r = Math.max(4.5, Math.min(10.5, 4 + (out / maxOutflow) * 6.5));
            const hasOverdue = p.dues.some((d) => d.status === 'overdue');
            const isShort = p.isShortfall;
            const fill = isShort || hasOverdue ? 'var(--overdue)' : 'var(--sun)';
            return (
              <g key={`sun-${p.date}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={hoverIdx === i ? r + 2.5 : r}
                  fill={fill}
                  stroke="var(--surface)"
                  strokeWidth="2"
                  style={{ transition: 'r 120ms ease' }}
                />
              </g>
            );
          })}

          {/* First shortfall label inside chart */}
          {runway.firstShortfallDate && !compact && (() => {
            const idx = points.findIndex((p) => p.date === runway.firstShortfallDate);
            if (idx < 0) return null;
            const x = Math.min(W - 140, Math.max(padL + 10, xAt(idx)));
            return (
              <g>
                <rect
                  x={x - 4}
                  y={Math.min(H - padB - 24, zeroY + 6)}
                  width={126}
                  height={20}
                  rx={4}
                  fill="var(--overdue-soft)"
                  stroke="var(--overdue)"
                  strokeWidth="0.8"
                />
                <text
                  x={x + 4}
                  y={Math.min(H - padB - 10, zeroY + 20)}
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--overdue)"
                >
                  Shortfall · {formatShortDate(runway.firstShortfallDate)}
                </text>
              </g>
            );
          })()}

          {/* Today divider pill */}
          <text x={padL + 4} y={14} fontSize="10" fontWeight="700" fill="var(--deep)" letterSpacing="0.06em">
            TODAY
          </text>
          <text
            x={padL + 48}
            y={14}
            fontSize="10"
            fontWeight="600"
            fill="var(--muted)"
            letterSpacing="0.06em"
          >
            FORECAST →
          </text>

          {/* Scrub cursor */}
          {activePoint && (
            <g>
              <line
                x1={activeX}
                y1={padT - 6}
                x2={activeX}
                y2={H - padB}
                stroke="var(--ink)"
                strokeWidth="1"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeX}
                cy={yAt(D(activePoint.balance).toNumber())}
                r="5.5"
                fill="var(--surface)"
                stroke="var(--ink)"
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* X-axis date ticks */}
          {xTickIndices.map((idx) => (
            <text
              key={`xt-${idx}`}
              x={xAt(idx)}
              y={H - 12}
              textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
              fontSize="10.5"
              fill="var(--muted)"
              className="tabular-nums"
            >
              {idx === 0 ? 'Today' : formatShortDate(points[idx].date)}
            </text>
          ))}
        </svg>

        {/* Active day item strip below SVG when hovering */}
        {activePoint && (activePoint.dues.length > 0 || activePoint.incomes.length > 0) && (
          <div className="px-4 py-2.5 border-t border-line bg-elevated/60 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
            {activePoint.incomes.map((inc) => (
              <span key={inc.id} className="inline-flex items-center gap-1.5 text-paid font-medium">
                <span>▲ {inc.name}</span>
                <span className="tabular-nums">+{formatMoney(inc.amount, { currency, locale, privacy })}</span>
              </span>
            ))}
            {activePoint.dues.map((d) => (
              <span key={d.id} className="inline-flex items-center gap-1.5 text-ink font-medium">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor:
                      d.status === 'overdue' ? 'var(--overdue)' : d.status === 'soon' ? 'var(--sun)' : 'var(--water)',
                  }}
                />
                <span>{d.name}</span>
                <span className="tabular-nums text-muted">
                  −{formatMoney(d.remainingAmount, { currency, locale, privacy })}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Compact Truth Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t-[3px] border-deep" />
          Actual today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-water" />
          Forecast cash level
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sun" />
          Due payment
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-paid" />
          Expected income
        </span>
        {runway.firstShortfallDate && (
          <span className="inline-flex items-center gap-1.5 text-overdue font-medium">
            <span className="w-3 h-2.5 rounded-sm border border-overdue/60 bg-overdue-soft" />
            Shortfall zone
          </span>
        )}
      </div>
    </div>
  );
};
