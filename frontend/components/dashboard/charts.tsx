'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { FoundationOverview } from '@/lib/types';

type AnalyticsData = NonNullable<FoundationOverview['analytics']>;

function formatCompact(n: number): string {
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  }
  if (n >= 1_000) {
    return `${Math.round(n / 1_000)}K`;
  }
  return String(Math.round(n));
}

export function MonthlyTrendChart({
  data,
  canSeeFinance,
  currency,
}: {
  data: AnalyticsData['revenue_trend'];
  canSeeFinance: boolean;
  currency: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const primarySeries = data.map((d) =>
    canSeeFinance ? (d.billed ?? 0) : d.orders_count
  );
  const secondarySeries = data.map((d) =>
    canSeeFinance ? (d.collected ?? 0) : d.dispatches_count
  );

  const maxRaw = Math.max(1, ...primarySeries, ...secondarySeries);
  const chartMax = Math.ceil(maxRaw * 1.15);

  const totalPrimary = primarySeries.reduce((sum, v) => sum + v, 0);
  const totalSecondary = secondarySeries.reduce((sum, v) => sum + v, 0);

  const activeIdx = hoveredIdx ?? Math.max(0, data.length - 1);
  const activePoint = data[activeIdx];

  const chartH = 160;
  const baselineY = 172;
  const leftPad = 42;
  const plotW = 478;
  const groupW = data.length > 0 ? plotW / data.length : plotW;

  const gridLines = [1, 0.66, 0.33, 0];

  return (
    <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-[#082e49]">
            {canSeeFinance ? 'Billing & Collections (6 Months)' : 'Rental & Dispatch Volume (6 Months)'}
          </h2>
          <p className="mt-0.5 text-xs text-[#557a90]">
            {canSeeFinance
              ? `${totalSecondary.toLocaleString()} ${currency} collected of ${totalPrimary.toLocaleString()} ${currency} billed`
              : `${totalPrimary} orders · ${totalSecondary} dispatches recorded`}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#3d637a]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0a3654]" />
            {canSeeFinance ? 'Billed' : 'Orders'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#3d637a]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#14b8a6]" />
            {canSeeFinance ? 'Collected' : 'Dispatches'}
          </span>
          {canSeeFinance && (
            <Link
              href="/reports"
              className="hidden sm:inline font-medium text-[#0f766e] hover:underline"
            >
              Details →
            </Link>
          )}
        </div>
      </div>

      {activePoint && (
        <div className="mb-3 rounded-lg border border-[#e1f0f8] bg-[#f7fbfe] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono font-semibold text-[#082e49]">{activePoint.label}</span>
          <div className="flex flex-wrap items-center gap-3 font-mono">
            {canSeeFinance ? (
              <>
                <span className="text-[#0a3654]">
                  Billed: <strong>{(activePoint.billed ?? 0).toLocaleString()} {currency}</strong>
                </span>
                <span className="text-[#0f766e]">
                  Collected: <strong>{(activePoint.collected ?? 0).toLocaleString()} {currency}</strong>
                </span>
              </>
            ) : (
              <>
                <span className="text-[#0a3654]">
                  Orders: <strong>{activePoint.orders_count}</strong>
                </span>
                <span className="text-[#0f766e]">
                  Dispatches: <strong>{activePoint.dispatches_count}</strong>
                </span>
              </>
            )}
            <span className="text-[#557a90]">
              Orders: {activePoint.orders_count} · Returns: {activePoint.returns_count}
            </span>
          </div>
        </div>
      )}

      <div className="w-full overflow-hidden">
        <svg viewBox="0 0 540 202" className="w-full h-auto block" role="img" aria-label="6-month trend chart">
          {gridLines.map((ratio, idx) => {
            const y = baselineY - ratio * chartH;
            const labelVal = Math.round(chartMax * ratio);
            return (
              <g key={idx}>
                <line
                  x1={leftPad}
                  x2={528}
                  y1={y}
                  y2={y}
                  stroke={ratio === 0 ? '#bcd8e7' : '#e1f0f8'}
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={leftPad - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#7495a8] text-[9px] font-mono"
                >
                  {formatCompact(labelVal)}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const xCenter = leftPad + idx * groupW + groupW / 2;
            const primaryVal = primarySeries[idx];
            const secondaryVal = secondarySeries[idx];

            const h1 = primaryVal > 0 ? Math.max(4, (primaryVal / chartMax) * chartH) : 2;
            const h2 = secondaryVal > 0 ? Math.max(4, (secondaryVal / chartMax) * chartH) : 2;

            const isHovered = hoveredIdx === idx;
            const barW = Math.min(20, Math.max(12, groupW * 0.24));
            const gap = 4;

            return (
              <g
                key={d.month}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={leftPad + idx * groupW + 2}
                  y={10}
                  width={Math.max(10, groupW - 4)}
                  height={baselineY - 10}
                  rx="6"
                  fill={isHovered ? '#eef7fc' : 'transparent'}
                />
                <rect
                  x={xCenter - barW - gap / 2}
                  y={baselineY - h1}
                  width={barW}
                  height={h1}
                  rx="3"
                  fill={primaryVal > 0 ? '#0a3654' : '#d6eaf5'}
                />
                <rect
                  x={xCenter + gap / 2}
                  y={baselineY - h2}
                  width={barW}
                  height={h2}
                  rx="3"
                  fill={secondaryVal > 0 ? '#14b8a6' : '#d6eaf5'}
                />
                <text
                  x={xCenter}
                  y={190}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    isHovered ? 'fill-[#082e49] font-semibold' : 'fill-[#557a90]'
                  }`}
                >
                  {d.short_label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function StockDonutChart({
  stockHealth,
}: {
  stockHealth: AnalyticsData['stock_health'];
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const total = Math.max(0, stockHealth.total);
  const segments = [
    { key: 'available', label: 'Available Yard', value: stockHealth.available, color: '#0a3654' },
    { key: 'out', label: 'Out on Site', value: stockHealth.out, color: '#14b8a6' },
    { key: 'damaged_repair', label: 'Damaged / Repair', value: stockHealth.damaged_repair, color: '#d97706' },
    { key: 'lost', label: 'Lost Units', value: stockHealth.lost, color: '#e11d48' },
  ];

  const radius = 48;
  const circumference = 2 * Math.PI * radius;

  const arcMeta = segments.reduce<Array<(typeof segments)[number] & { length: number; offset: number }>>(
    (acc, seg) => {
      const prevCovered = acc.reduce((s, item) => s + item.length, 0);
      const frac = total > 0 ? seg.value / total : 0;
      const length = frac * circumference;
      acc.push({
        ...seg,
        length,
        offset: -prevCovered,
      });
      return acc;
    },
    []
  );

  const hoveredSeg = segments.find((s) => s.key === hoveredKey);

  return (
    <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#082e49]">Stock Distribution</h2>
          <p className="text-xs text-[#557a90]">Physical yard &amp; site units</p>
        </div>
        <Link href="/inventory" className="text-xs font-medium text-[#0f766e] hover:underline">
          Yard →
        </Link>
      </div>

      <div className="flex items-center justify-center py-2">
        <svg viewBox="0 0 132 132" className="h-36 w-36" role="img" aria-label="Stock status donut chart">
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="#e1f0f8"
            strokeWidth="16"
          />
          <g transform="rotate(-90 66 66)">
            {total > 0 &&
              arcMeta.map((seg) =>
                seg.length > 0 ? (
                  <circle
                    key={seg.key}
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={hoveredKey === seg.key ? 19 : 16}
                    strokeDasharray={`${seg.length} ${circumference}`}
                    strokeDashoffset={seg.offset}
                    className="transition-all duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                  />
                ) : null
              )}
          </g>
          <text
            x="66"
            y="62"
            textAnchor="middle"
            className="fill-[#082e49] font-mono text-[15px] font-bold"
          >
            {(hoveredSeg ? hoveredSeg.value : total).toLocaleString()}
          </text>
          <text
            x="66"
            y="77"
            textAnchor="middle"
            className="fill-[#557a90] text-[8.5px] font-mono uppercase"
          >
            {hoveredSeg ? hoveredSeg.label.split(' ')[0] : 'Total Units'}
          </text>
        </svg>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[#e1f0f8]">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div
              key={seg.key}
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between rounded-md px-2 py-1 text-xs transition-colors cursor-default ${
                hoveredKey === seg.key ? 'bg-[#eef7fc]' : ''
              }`}
            >
              <span className="flex items-center gap-2 text-[#3d637a]">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                {seg.label}
              </span>
              <span className="font-mono font-semibold text-[#082e49] tabular-nums">
                {seg.value.toLocaleString()}{' '}
                <span className="text-[11px] font-normal text-[#557a90]">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function InvoiceAgeingCard({
  ageing,
  currency,
}: {
  ageing: NonNullable<AnalyticsData['invoice_ageing']>;
  currency: string;
}) {
  const rows = [
    { label: 'Current (Not Due)', amount: ageing.current, color: '#0a3654' },
    { label: '1–30 Days Overdue', amount: ageing.days_1_30, color: '#0d9488' },
    { label: '31–60 Days Overdue', amount: ageing.days_31_60, color: '#d97706' },
    { label: '61+ Days Overdue', amount: ageing.days_61_plus, color: '#e11d48' },
  ];

  const maxVal = Math.max(1, ...rows.map((r) => r.amount));

  return (
    <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#082e49]">Receivables Ageing</h2>
          <p className="text-xs text-[#557a90]">
            {ageing.total_due.toLocaleString()} {currency} total open
          </p>
        </div>
        <Link href="/invoices" className="text-xs font-medium text-[#0f766e] hover:underline">
          Invoices →
        </Link>
      </div>

      <div className="space-y-3">
        {rows.map((row) => {
          const widthPct = row.amount > 0 ? Math.max(4, Math.round((row.amount / maxVal) * 100)) : 0;
          return (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#3d637a]">{row.label}</span>
                <span className="font-mono font-semibold text-[#082e49] tabular-nums">
                  {row.amount.toLocaleString()} {currency}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#e1f0f8] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${widthPct}%`, backgroundColor: row.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PipelineAndSourcingCard({
  pipeline,
  sourcingMix,
}: {
  pipeline: AnalyticsData['order_pipeline'];
  sourcingMix: AnalyticsData['sourcing_mix'];
}) {
  const maxCount = Math.max(1, ...pipeline.map((p) => p.count));

  return (
    <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#082e49]">Order Pipeline &amp; Sourcing</h2>
          <p className="text-xs text-[#557a90]">
            Owned vs. supplier allocation mix
          </p>
        </div>
        <Link href="/orders" className="text-xs font-medium text-[#0f766e] hover:underline">
          Orders →
        </Link>
      </div>

      <div className="rounded-lg border border-[#e1f0f8] bg-[#f7fbfe] p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#082e49]">
            Owned {sourcingMix.owned_pct}% ({sourcingMix.owned_units})
          </span>
          <span className="font-medium text-[#0f766e]">
            Supplier {sourcingMix.supplier_pct}% ({sourcingMix.supplier_units})
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-[#d6eaf5] overflow-hidden flex">
          <div
            className="h-full bg-[#0a3654]"
            style={{ width: `${sourcingMix.owned_pct}%` }}
          />
          <div
            className="h-full bg-[#14b8a6]"
            style={{ width: `${sourcingMix.supplier_pct}%` }}
          />
        </div>
      </div>

      <div className="space-y-2">
        {pipeline.map((stage) => {
          const widthPct = stage.count > 0 ? Math.max(6, Math.round((stage.count / maxCount) * 100)) : 0;
          return (
            <div key={stage.status} className="grid grid-cols-12 items-center gap-2 text-xs">
              <span className="col-span-5 truncate text-[#3d637a]">{stage.label}</span>
              <div className="col-span-5 h-2 rounded-full bg-[#e1f0f8] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0a3654]"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
              <span className="col-span-2 text-right font-mono font-semibold text-[#082e49] tabular-nums">
                {stage.count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TopMaterialsCard({
  materials,
}: {
  materials: AnalyticsData['top_materials'];
}) {
  const maxQty = Math.max(1, ...materials.map((m) => m.total_qty));

  return (
    <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#082e49]">Top Rented Materials</h2>
          <p className="text-xs text-[#557a90]">Highest cumulative order volume</p>
        </div>
        <Link href="/rates?tab=availability" className="text-xs font-medium text-[#0f766e] hover:underline">
          Availability →
        </Link>
      </div>

      {materials.length === 0 ? (
        <p className="py-8 text-center text-xs text-[#557a90]">No rental lines recorded yet.</p>
      ) : (
        <div className="space-y-3">
          {materials.map((mat) => {
            const pct = Math.max(6, Math.round((mat.total_qty / maxQty) * 100));
            return (
              <div key={mat.material_id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-[#082e49]">
                    <span className="font-mono text-[11px] text-[#557a90] mr-1.5">{mat.code}</span>
                    {mat.name}
                  </span>
                  <span className="shrink-0 font-mono font-semibold text-[#0a3654] tabular-nums">
                    {mat.total_qty.toLocaleString()} {mat.unit}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#e1f0f8] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#14b8a6] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
