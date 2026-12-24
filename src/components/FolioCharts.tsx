/**
 * Crisp, theme-aware, pure SVG interactive charts, customizable Ledger table,
 * Cross-Tab Matrix, KPI Strip & Leaderboard renderers for Chronicle Folio.
 */
import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  EntrySnapshot,
  FolioLedgerColumn,
  FolioWidget,
  MediaItem,
  UnitNumber,
} from '../types/chronicle';
import { formatUnitLabel, normalizeName } from '../engine/normalize';
import {
  buildDefaultLedgerColumns,
  computeBarChartData,
  computeChapterEvolution,
  computeCrossTabMatrix,
  computeDimensionGrouping,
  computeLeaderboard,
  computeMetricForSnapshots,
  evaluateSchemaQuery,
  formatLedgerCellPlain,
  type FolioCrossFilter,
  type FolioEngineContext,
} from '../utils/folioEngine';
import { EntryAvatar } from './KindIcon';

export interface FolioWidgetRenderProps {
  widget: FolioWidget;
  ctx: FolioEngineContext;
  mediaById: Map<string, MediaItem>;
  crossFilter: FolioCrossFilter | null;
  crossFilterEnabled: boolean;
  svgRef?: React.Ref<SVGSVGElement>;
  onSelectBucket: (label: string, entryIds: string[]) => void;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
  onUpdateWidget?: (patch: Partial<FolioWidget>) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeArcSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number,
): string {
  const sweep = Math.min(endAngle - startAngle, Math.PI * 1.9999);
  const end = startAngle + sweep;
  const largeArc = sweep > Math.PI ? 1 : 0;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, end);
  if (innerR <= 0) {
    return `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
  }
  const p3 = polarToCartesian(cx, cy, innerR, end);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

export function FolioWidgetBody({
  widget,
  ctx,
  mediaById,
  crossFilter,
  crossFilterEnabled,
  svgRef,
  onSelectBucket,
  onPeekEntry,
  onOpenEntry,
  onUpdateWidget,
}: FolioWidgetRenderProps) {
  const effectiveCrossFilter =
    crossFilter && crossFilter.sourceWidgetId !== widget.id ? crossFilter : null;

  const evalResult = useMemo(
    () => evaluateSchemaQuery(widget.query, ctx, widget.chapterPin ?? undefined, effectiveCrossFilter),
    [widget.query, ctx, widget.chapterPin, effectiveCrossFilter],
  );

  const { snapshots, effectiveChapter, tables } = evalResult;

  if (widget.type === 'note') {
    return (
      <div className="text-sm text-[var(--ink-muted)] leading-relaxed whitespace-pre-wrap">
        {widget.noteText?.trim() || 'Click Edit to add dossier notes, reading theories, or section commentary.'}
      </div>
    );
  }

  if (widget.type === 'kpi') {
    const activeCount = snapshots.filter((s) => !s.statusInactive).length;
    const totalLinks = computeMetricForSnapshots(snapshots, { type: 'degree' }, ctx, tables);
    const kindCount = new Set(snapshots.map((s) => s.kind.id)).size;
    const customMetricVal =
      widget.metric && widget.metric.type !== 'count'
        ? computeMetricForSnapshots(snapshots, widget.metric, ctx, tables)
        : null;

    const tiles = [
      {
        label: 'Matching Entries',
        value: String(snapshots.length),
        sub: `${activeCount} active`,
      },
      {
        label: 'Active Connections',
        value: String(Math.round(totalLinks / 2)),
        sub: `${totalLinks} link endpoints`,
      },
      {
        label: 'Distinct Kinds',
        value: String(kindCount),
        sub: `of ${ctx.kinds.length} configured`,
      },
      customMetricVal !== null
        ? {
            label: 'Custom Metric',
            value: String(customMetricVal),
            sub: widget.metric?.type.replace('field_', '').toUpperCase() || '',
          }
        : {
            label: 'Snapshot Chapter',
            value: formatUnitLabel(ctx.story.vocabulary.unitShort, effectiveChapter),
            sub: widget.chapterPin != null ? 'Pinned snapshot' : 'Live slider',
          },
    ];

    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3.5 py-3"
          >
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">{t.label}</div>
            <div className="mt-1 font-display text-2xl font-semibold text-[var(--ink)] font-mono tabular-nums">
              {t.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{t.sub}</div>
          </div>
        ))}
      </div>
    );
  }

  if (widget.type === 'pie' || widget.type === 'donut') {
    return (
      <FolioPieDonutChart
        widget={widget}
        snapshots={snapshots}
        ctx={ctx}
        tables={tables}
        svgRef={svgRef}
        isDonut={widget.type === 'donut'}
        crossFilterEnabled={crossFilterEnabled}
        onSelectBucket={onSelectBucket}
      />
    );
  }

  if (widget.type === 'bar' || widget.type === 'hbar') {
    return (
      <FolioBarChart
        widget={widget}
        snapshots={snapshots}
        ctx={ctx}
        tables={tables}
        svgRef={svgRef}
        horizontal={widget.type === 'hbar'}
        onSelectBucket={onSelectBucket}
      />
    );
  }

  if (widget.type === 'evolution') {
    return (
      <FolioEvolutionChart
        widget={widget}
        ctx={ctx}
        effectiveChapter={effectiveChapter}
        svgRef={svgRef}
      />
    );
  }

  if (widget.type === 'matrix') {
    return (
      <FolioMatrixChart
        widget={widget}
        snapshots={snapshots}
        ctx={ctx}
        tables={tables}
        onSelectBucket={onSelectBucket}
      />
    );
  }

  if (widget.type === 'leaderboard') {
    const rows = computeLeaderboard(
      snapshots,
      widget.metric ?? { type: 'degree' },
      ctx,
      tables,
      widget.limit ?? 10,
    );
    const maxVal = Math.max(1, ...rows.map((r) => r.value));
    if (rows.length === 0) {
      return <EmptyWidgetState message="No entries match this leaderboard's filters." />;
    }
    return (
      <div className="space-y-2">
        {rows.map((row, idx) => (
          <button
            key={row.entryId}
            type="button"
            onClick={() => onPeekEntry(row.entryId)}
            className="w-full text-left group rounded-lg px-2 py-1.5 hover:bg-[var(--surface-2)]/70 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 text-right font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                  {idx + 1}.
                </span>
                <EntryAvatar
                  name={row.name}
                  kind={row.kind}
                  mediaItem={row.pictureId ? mediaById.get(row.pictureId) : null}
                  size="xs"
                />
                <span className="font-medium text-[var(--ink)] group-hover:text-[var(--accent)] truncate">
                  {row.name}
                </span>
                <span className="text-[11px] text-[var(--ink-muted)] hidden sm:inline truncate">
                  · {row.kindName}
                </span>
              </div>
              <span className="font-mono tabular-nums font-semibold text-[var(--ink)] shrink-0">
                {row.displayValue}
              </span>
            </div>
            <div className="mt-1 ml-7 h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${Math.max(4, Math.round((row.value / maxVal) * 100))}%`,
                  backgroundColor: row.kindColor,
                }}
              />
            </div>
          </button>
        ))}
      </div>
    );
  }

  return (
    <FolioLedgerTable
      widget={widget}
      snapshots={snapshots}
      ctx={ctx}
      tables={tables}
      mediaById={mediaById}
      onPeekEntry={onPeekEntry}
      onOpenEntry={onOpenEntry}
      onUpdateWidget={onUpdateWidget}
    />
  );
}

function EmptyWidgetState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] py-8 px-4 text-center text-xs text-[var(--ink-muted)]">
      {message}
    </div>
  );
}

function FolioPieDonutChart({
  widget,
  snapshots,
  ctx,
  tables,
  svgRef,
  isDonut,
  crossFilterEnabled,
  onSelectBucket,
}: {
  widget: FolioWidget;
  snapshots: EntrySnapshot[];
  ctx: FolioEngineContext;
  tables: ReturnType<typeof evaluateSchemaQuery>['tables'];
  svgRef?: React.Ref<SVGSVGElement>;
  isDonut: boolean;
  crossFilterEnabled: boolean;
  onSelectBucket: (label: string, entryIds: string[]) => void;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const buckets = useMemo(
    () =>
      computeDimensionGrouping(
        snapshots,
        widget.groupBy ?? { type: 'kind' },
        ctx,
        tables,
        widget.limit ?? 10,
      ),
    [snapshots, widget.groupBy, ctx, tables, widget.limit],
  );

  const metric = widget.metric ?? { type: 'count' };
  const slices = useMemo(() => {
    const scored = buckets
      .map((b) => ({
        ...b,
        value: computeMetricForSnapshots(b.snapshots, metric, ctx, tables),
      }))
      .filter((s) => s.value > 0);
    const total = scored.reduce((sum, s) => sum + s.value, 0) || 1;
    let cursor = -Math.PI / 2;
    return scored.map((s) => {
      const angle = (s.value / total) * Math.PI * 2;
      const startAngle = cursor;
      const endAngle = cursor + angle;
      cursor = endAngle;
      return {
        ...s,
        pct: Math.round((s.value / total) * 1000) / 10,
        startAngle,
        endAngle,
      };
    });
  }, [buckets, metric, ctx, tables]);

  const totalValue = slices.reduce((s, x) => s + x.value, 0);
  const hovered = slices.find((s) => s.key === hoveredKey) ?? null;

  if (slices.length === 0) {
    return <EmptyWidgetState message="No matching entries to plot at this chapter." />;
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-3.5">
      <div className="relative shrink-0">
        <svg
          ref={svgRef}
          viewBox="0 0 220 220"
          className="w-36 h-36 sm:w-40 sm:h-40 overflow-visible"
          role="img"
          aria-label={widget.title}
        >
          {slices.map((s) => {
            const isHov = hoveredKey === s.key;
            const midAngle = (s.startAngle + s.endAngle) / 2;
            const dx = isHov ? Math.cos(midAngle) * 5 : 0;
            const dy = isHov ? Math.sin(midAngle) * 5 : 0;
            return (
              <path
                key={s.key}
                d={describeArcSlice(110, 110, 92, isDonut ? 54 : 0, s.startAngle, s.endAngle)}
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth="2"
                transform={`translate(${dx}, ${dy})`}
                className="cursor-pointer transition-transform duration-150"
                style={{ opacity: hoveredKey && !isHov ? 0.55 : 1 }}
                onMouseEnter={() => setHoveredKey(s.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onSelectBucket(s.label, s.entryIds)}
              >
                <title>{`${s.label}: ${s.value} (${s.pct}%)`}</title>
              </path>
            );
          })}
          {isDonut && (
            <g>
              <text
                x="110"
                y="105"
                textAnchor="middle"
                fill="var(--ink)"
                fontSize="22"
                fontWeight="700"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {hovered ? hovered.value : totalValue}
              </text>
              <text
                x="110"
                y="124"
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="11"
              >
                {hovered
                  ? hovered.label.length > 15
                    ? `${hovered.label.slice(0, 14)}…`
                    : hovered.label
                  : 'Total'}
              </text>
            </g>
          )}
        </svg>
      </div>

      <div className="flex-1 w-full min-w-0 space-y-0.5 max-h-60 overflow-y-auto pr-1">
        {slices.map((s) => {
          const isHov = hoveredKey === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onMouseEnter={() => setHoveredKey(s.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onClick={() => onSelectBucket(s.label, s.entryIds)}
              title={
                crossFilterEnabled
                  ? `Click to filter board & inspect ${s.label}`
                  : `Click to inspect ${s.label}`
              }
              className={`w-full flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors cursor-pointer ${
                isHov ? 'bg-[var(--surface-2)] text-[var(--ink)]' : 'hover:bg-[var(--surface-2)]/60 text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate font-medium">{s.label}</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)] shrink-0">
                <strong className="text-[var(--ink)]">{s.value}</strong> ({s.pct}%)
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FolioBarChart({
  widget,
  snapshots,
  ctx,
  tables,
  svgRef,
  horizontal,
  onSelectBucket,
}: {
  widget: FolioWidget;
  snapshots: EntrySnapshot[];
  ctx: FolioEngineContext;
  tables: ReturnType<typeof evaluateSchemaQuery>['tables'];
  svgRef?: React.Ref<SVGSVGElement>;
  horizontal: boolean;
  onSelectBucket: (label: string, entryIds: string[]) => void;
}) {
  const { bars, stackLegend } = useMemo(
    () =>
      computeBarChartData(
        snapshots,
        widget.groupBy ?? { type: 'kind' },
        widget.secondaryGroupBy,
        widget.metric ?? { type: 'count' },
        ctx,
        tables,
        widget.limit ?? 10,
      ),
    [snapshots, widget.groupBy, widget.secondaryGroupBy, widget.metric, ctx, tables, widget.limit],
  );

  if (bars.length === 0) {
    return <EmptyWidgetState message="No matching data to plot." />;
  }

  const maxVal = Math.max(1, ...bars.map((b) => b.value));

  if (horizontal) {
    const rowH = 30;
    const labelW = 148;
    const chartW = 360;
    const rightPad = 48;
    const totalW = labelW + chartW + rightPad;
    const totalH = Math.max(140, bars.length * rowH + 16);

    return (
      <div className="space-y-2">
        {stackLegend.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
            {stackLegend.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
            ))}
          </div>
        )}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${totalW} ${totalH}`}
          className="w-full h-auto max-h-72"
          role="img"
          aria-label={widget.title}
        >
          {bars.map((bar, idx) => {
            const y = idx * rowH + 8;
            const fullBarW = Math.max(4, (bar.value / maxVal) * chartW);
            let stackCursor = labelW;
            return (
              <g
                key={bar.key}
                className="cursor-pointer group"
                onClick={() => onSelectBucket(bar.label, bar.entryIds)}
              >
                <text
                  x={labelW - 10}
                  y={y + 15}
                  textAnchor="end"
                  fill="var(--ink)"
                  fontSize="12"
                >
                  {bar.label.length > 20 ? `${bar.label.slice(0, 19)}…` : bar.label}
                </text>
                <rect
                  x={labelW}
                  y={y + 3}
                  width={chartW}
                  height={16}
                  rx={4}
                  fill="var(--surface-2)"
                />
                {bar.segments && bar.segments.length > 0 ? (
                  bar.segments.map((seg) => {
                    const segW = Math.max(2, (seg.value / maxVal) * chartW);
                    const rx = stackCursor;
                    stackCursor += segW;
                    return (
                      <rect
                        key={seg.key}
                        x={rx}
                        y={y + 3}
                        width={segW}
                        height={16}
                        rx={2}
                        fill={seg.color}
                      >
                        <title>{`${bar.label} · ${seg.label}: ${seg.value}`}</title>
                      </rect>
                    );
                  })
                ) : (
                  <rect
                    x={labelW}
                    y={y + 3}
                    width={fullBarW}
                    height={16}
                    rx={4}
                    fill={bar.color}
                  >
                    <title>{`${bar.label}: ${bar.value}`}</title>
                  </rect>
                )}
                <text
                  x={labelW + fullBarW + 8}
                  y={y + 15}
                  fill="var(--ink-muted)"
                  fontSize="11"
                  fontWeight="600"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {bar.value}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // Vertical Bar Chart
  const w = 520;
  const h = 230;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 46;
  const innerW = w - padLeft - padRight;
  const innerH = h - padTop - padBottom;
  const slotW = innerW / bars.length;
  const barW = Math.max(12, Math.min(44, slotW * 0.62));

  return (
    <div className="space-y-2">
      {stackLegend.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
          {stackLegend.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto max-h-64"
        role="img"
        aria-label={widget.title}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const gy = padTop + innerH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={gy}
                x2={w - padRight}
                y2={gy}
                stroke="var(--border)"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 6}
                y={gy + 4}
                textAnchor="end"
                fill="var(--ink-muted)"
                fontSize="10"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}
        {bars.map((bar, idx) => {
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const totalH = Math.max(3, (bar.value / maxVal) * innerH);
          const topY = padTop + innerH - totalH;
          let stackY = padTop + innerH;

          return (
            <g
              key={bar.key}
              className="cursor-pointer"
              onClick={() => onSelectBucket(bar.label, bar.entryIds)}
            >
              {bar.segments && bar.segments.length > 0 ? (
                bar.segments.map((seg) => {
                  const segH = Math.max(2, (seg.value / maxVal) * innerH);
                  stackY -= segH;
                  return (
                    <rect
                      key={seg.key}
                      x={x}
                      y={stackY}
                      width={barW}
                      height={segH}
                      rx={2}
                      fill={seg.color}
                    >
                      <title>{`${bar.label} · ${seg.label}: ${seg.value}`}</title>
                    </rect>
                  );
                })
              ) : (
                <rect
                  x={x}
                  y={topY}
                  width={barW}
                  height={totalH}
                  rx={4}
                  fill={bar.color}
                >
                  <title>{`${bar.label}: ${bar.value}`}</title>
                </rect>
              )}
              <text
                x={x + barW / 2}
                y={topY - 5}
                textAnchor="middle"
                fill="var(--ink)"
                fontSize="10"
                fontWeight="600"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {bar.value}
              </text>
              <text
                x={x + barW / 2}
                y={h - 14}
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="10"
              >
                {bar.label.length > 10 ? `${bar.label.slice(0, 9)}…` : bar.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function FolioEvolutionChart({
  widget,
  ctx,
  effectiveChapter,
  svgRef,
}: {
  widget: FolioWidget;
  ctx: FolioEngineContext;
  effectiveChapter: UnitNumber;
  svgRef?: React.Ref<SVGSVGElement>;
}) {
  const { chapters, series, arcs } = useMemo(
    () => computeChapterEvolution(widget, ctx, effectiveChapter),
    [widget, ctx, effectiveChapter],
  );

  if (series.length === 0 || chapters.length < 2) {
    return <EmptyWidgetState message="Not enough chapter history to plot an evolution curve yet." />;
  }

  const w = 540;
  const h = 230;
  const padLeft = 38;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const innerW = w - padLeft - padRight;
  const innerH = h - padTop - padBottom;

  const minCh = chapters[0];
  const maxCh = Math.max(minCh + 1, chapters[chapters.length - 1]);
  const maxVal = Math.max(
    1,
    ...series.flatMap((s) => s.points.map((p) => p.value)),
  );

  const xOf = (ch: UnitNumber) => padLeft + ((ch - minCh) / (maxCh - minCh)) * innerW;
  const yOf = (val: number) => padTop + innerH - (val / maxVal) * innerH;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
            <span className="font-mono tabular-nums text-[var(--ink-muted)]">
              ({s.points[s.points.length - 1]?.value ?? 0})
            </span>
          </span>
        ))}
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto max-h-64"
        role="img"
        aria-label={widget.title}
      >
        {/* Subtle Arc vertical bands */}
        {arcs.map((arc, idx) => {
          const x1 = xOf(Math.max(minCh, arc.from));
          const x2 = xOf(Math.min(maxCh, arc.to));
          if (x2 <= x1) return null;
          return (
            <g key={arc.id}>
              <rect
                x={x1}
                y={padTop}
                width={x2 - x1}
                height={innerH}
                fill={arc.color}
                opacity={idx % 2 === 0 ? 0.055 : 0.03}
              />
              {x2 - x1 > 48 && (
                <text
                  x={(x1 + x2) / 2}
                  y={padTop + 11}
                  textAnchor="middle"
                  fill="var(--ink-muted)"
                  fontSize="9"
                >
                  {arc.name.length > 14 ? `${arc.name.slice(0, 13)}…` : arc.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const gy = padTop + innerH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={gy}
                x2={w - padRight}
                y2={gy}
                stroke="var(--border)"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 6}
                y={gy + 3}
                textAnchor="end"
                fill="var(--ink-muted)"
                fontSize="10"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}

        {/* Series paths & end markers */}
        {series.map((s) => {
          const d = s.points
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.chapter)} ${yOf(p.value)}`)
            .join(' ');
          const areaD = `${d} L ${xOf(s.points[s.points.length - 1].chapter)} ${padTop + innerH} L ${xOf(s.points[0].chapter)} ${padTop + innerH} Z`;
          const last = s.points[s.points.length - 1];
          return (
            <g key={s.id}>
              {series.length === 1 && (
                <path d={areaD} fill={s.color} opacity={0.12} />
              )}
              <path
                d={d}
                fill="none"
                stroke={s.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {s.points.map((pt, i) =>
                i % Math.max(1, Math.floor(s.points.length / 8)) === 0 || i === s.points.length - 1 ? (
                  <circle
                    key={`${s.id}_${pt.chapter}`}
                    cx={xOf(pt.chapter)}
                    cy={yOf(pt.value)}
                    r={i === s.points.length - 1 ? 3.5 : 2.2}
                    fill={s.color}
                  >
                    <title>{`${s.label} at ${formatUnitLabel(ctx.story.vocabulary.unitShort, pt.chapter)}: ${pt.value}`}</title>
                  </circle>
                ) : null,
              )}
              {last && (
                <circle
                  cx={xOf(last.chapter)}
                  cy={yOf(last.value)}
                  r="4"
                  fill="var(--surface)"
                  stroke={s.color}
                  strokeWidth="2"
                />
              )}
            </g>
          );
        })}

        {/* X axis ticks */}
        {[minCh, Math.round((minCh + maxCh) / 2), maxCh].map((ch, idx) => (
          <text
            key={`${ch}_${idx}`}
            x={xOf(ch)}
            y={h - 10}
            textAnchor={idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle'}
            fill="var(--ink-muted)"
            fontSize="10"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatUnitLabel(ctx.story.vocabulary.unitShort, ch)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function FolioMatrixChart({
  widget,
  snapshots,
  ctx,
  tables,
  onSelectBucket,
}: {
  widget: FolioWidget;
  snapshots: EntrySnapshot[];
  ctx: FolioEngineContext;
  tables: ReturnType<typeof evaluateSchemaQuery>['tables'];
  onSelectBucket: (label: string, entryIds: string[]) => void;
}) {
  const matrix = useMemo(
    () =>
      computeCrossTabMatrix(
        snapshots,
        widget.groupBy ?? { type: 'kind' },
        widget.secondaryGroupBy ?? { type: 'status' },
        ctx,
        tables,
        widget.limit ?? 8,
      ),
    [snapshots, widget.groupBy, widget.secondaryGroupBy, ctx, tables, widget.limit],
  );

  if (matrix.rows.length === 0 || matrix.cols.length === 0) {
    return <EmptyWidgetState message="No intersections available for the selected dimensions." />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-[var(--border)]">
            <th className="py-2 pr-3 text-left font-medium text-[var(--ink-muted)]">
              Dimension
            </th>
            {matrix.cols.map((col) => (
              <th
                key={col.key}
                className="px-2 py-2 text-center font-medium text-[var(--ink)] max-w-[110px] truncate"
                title={col.label}
              >
                {col.label.length > 14 ? `${col.label.slice(0, 13)}…` : col.label}
              </th>
            ))}
            <th className="pl-2 py-2 text-right font-semibold text-[var(--ink-muted)]">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/60">
          {matrix.rows.map((row) => (
            <tr key={row.key}>
              <td className="py-2 pr-3 font-medium text-[var(--ink)] whitespace-nowrap max-w-[160px] truncate">
                <span
                  className="inline-block h-2 w-2 rounded-xs mr-1.5"
                  style={{ backgroundColor: row.color }}
                />
                {row.label}
              </td>
              {matrix.cols.map((col) => {
                const cell = matrix.cells[`${row.key}::${col.key}`] ?? { count: 0, entryIds: [] };
                const intensity = matrix.maxCell > 0 ? cell.count / matrix.maxCell : 0;
                return (
                  <td key={col.key} className="p-1 text-center">
                    <button
                      type="button"
                      disabled={cell.count === 0}
                      onClick={() =>
                        onSelectBucket(`${row.label} × ${col.label}`, cell.entryIds)
                      }
                      className={`w-full min-w-[38px] rounded-md py-1.5 font-mono tabular-nums transition-colors ${
                        cell.count > 0
                          ? 'cursor-pointer font-semibold hover:ring-1 hover:ring-[var(--accent)]'
                          : 'text-[var(--ink-muted)]/40 cursor-default'
                      }`}
                      style={
                        cell.count > 0
                          ? {
                              backgroundColor: `color-mix(in srgb, var(--accent) ${Math.round(12 + intensity * 46)}%, transparent)`,
                              color: intensity > 0.65 ? 'var(--ink)' : 'var(--ink)',
                            }
                          : undefined
                      }
                    >
                      {cell.count > 0 ? cell.count : '·'}
                    </button>
                  </td>
                );
              })}
              <td className="pl-2 py-2 text-right font-mono tabular-nums font-semibold text-[var(--ink-muted)]">
                {row.total}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FolioLedgerTable({
  widget,
  snapshots,
  ctx,
  tables,
  mediaById,
  onPeekEntry,
  onOpenEntry,
  onUpdateWidget,
}: {
  widget: FolioWidget;
  snapshots: EntrySnapshot[];
  ctx: FolioEngineContext;
  tables: ReturnType<typeof evaluateSchemaQuery>['tables'];
  mediaById: Map<string, MediaItem>;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
  onUpdateWidget?: (patch: Partial<FolioWidget>) => void;
}) {
  const [tableSearch, setTableSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showColumnPicker, setShowColumnPicker] = useState(false);

  const columns: FolioLedgerColumn[] = useMemo(
    () =>
      widget.ledgerColumns && widget.ledgerColumns.length > 0
        ? widget.ledgerColumns
        : buildDefaultLedgerColumns(ctx.kinds, ctx.relationTypes, widget.query.kindIds),
    [widget.ledgerColumns, ctx.kinds, ctx.relationTypes, widget.query.kindIds],
  );

  const sortColId = widget.ledgerSortBy || 'col_entry';
  const sortDir = widget.ledgerSortDir || 'asc';

  const filteredSnaps = useMemo(() => {
    const q = normalizeName(tableSearch);
    const base = q
      ? snapshots.filter((snap) =>
          columns.some((col) => normalizeName(formatLedgerCellPlain(snap, col, ctx, tables)).includes(q)),
        )
      : snapshots.slice();

    const sortCol = columns.find((c) => c.id === sortColId) ?? columns[0];
    base.sort((a, b) => {
      if (!sortCol) return a.name.localeCompare(b.name);
      if (sortCol.kind === 'degree') {
        const da = (tables.activeByEntry.get(a.entry.id) ?? []).length;
        const db = (tables.activeByEntry.get(b.entry.id) ?? []).length;
        return sortDir === 'asc' ? da - db : db - da;
      }
      if (sortCol.kind === 'first_seen') {
        return sortDir === 'asc' ? a.firstSeen - b.firstSeen : b.firstSeen - a.firstSeen;
      }
      if (sortCol.kind === 'last_seen') {
        return sortDir === 'asc' ? a.lastSeen - b.lastSeen : b.lastSeen - a.lastSeen;
      }
      if (sortCol.kind === 'appearances') {
        const aa = ctx.index.entryTimelines.get(a.entry.id)?.seenChapters.length ?? 1;
        const ab = ctx.index.entryTimelines.get(b.entry.id)?.seenChapters.length ?? 1;
        return sortDir === 'asc' ? aa - ab : ab - aa;
      }
      const va = formatLedgerCellPlain(a, sortCol, ctx, tables);
      const vb = formatLedgerCellPlain(b, sortCol, ctx, tables);
      const cmp = va.localeCompare(vb, undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return base;
  }, [snapshots, tableSearch, columns, sortColId, sortDir, ctx, tables]);

  const grouped = useMemo(() => {
    if (!widget.ledgerGroupBy) return null;
    return computeDimensionGrouping(filteredSnaps, widget.ledgerGroupBy, ctx, tables, 20);
  }, [filteredSnaps, widget.ledgerGroupBy, ctx, tables]);

  const toggleSort = (colId: string) => {
    if (!onUpdateWidget) return;
    if (sortColId === colId) {
      onUpdateWidget({ ledgerSortDir: sortDir === 'asc' ? 'desc' : 'asc' });
    } else {
      onUpdateWidget({ ledgerSortBy: colId, ledgerSortDir: 'asc' });
    }
  };

  // All available dynamic columns for quick inline customization
  const availableQuickCols = useMemo(() => {
    const out: FolioLedgerColumn[] = [
      { id: 'col_entry', kind: 'entry', label: 'Entry' },
      { id: 'col_kind', kind: 'kind', label: 'Kind' },
      { id: 'col_status', kind: 'status', label: 'Status' },
      { id: 'col_degree', kind: 'degree', label: 'Links' },
      { id: 'col_first', kind: 'first_seen', label: 'First seen' },
      { id: 'col_last', kind: 'last_seen', label: 'Last seen' },
      { id: 'col_apps', kind: 'appearances', label: 'Appearances' },
    ];
    const seenFields = new Set<string>();
    const relevantKinds =
      widget.query.kindIds.length > 0
        ? ctx.kinds.filter((k) => widget.query.kindIds.includes(k.id))
        : ctx.kinds;
    for (const k of relevantKinds) {
      for (const f of k.fields) {
        if (f.archived || seenFields.has(f.id)) continue;
        seenFields.add(f.id);
        out.push({ id: `col_f_${f.id}`, kind: 'field', fieldId: f.id, label: f.label });
      }
    }
    for (const r of ctx.relationTypes.filter((rt) => !rt.archived)) {
      out.push({
        id: `col_r_${r.id}`,
        kind: 'relation',
        relationTypeId: r.id,
        direction: 'any',
        label: r.sheetHeading || r.name,
      });
    }
    return out;
  }, [ctx.kinds, ctx.relationTypes, widget.query.kindIds]);

  const renderRow = (snap: EntrySnapshot) => (
    <tr
      key={snap.entry.id}
      className="hover:bg-[var(--surface-2)]/55 transition-colors"
    >
      {columns.map((col) => {
        if (col.kind === 'entry') {
          return (
            <td key={col.id} className="py-2 pr-3 whitespace-nowrap">
              <div className="flex items-center gap-2">
                <EntryAvatar
                  name={snap.name}
                  kind={snap.kind}
                  mediaItem={snap.pictureId ? mediaById.get(snap.pictureId) : null}
                  size="xs"
                />
                <button
                  type="button"
                  onClick={() => onPeekEntry(snap.entry.id)}
                  onDoubleClick={() => onOpenEntry(snap.entry.id)}
                  className="font-medium text-[var(--ink)] hover:text-[var(--accent)] text-left cursor-pointer"
                >
                  {snap.name}
                </button>
              </div>
            </td>
          );
        }
        if (col.kind === 'kind') {
          return (
            <td key={col.id} className="px-2.5 py-2 whitespace-nowrap text-[var(--ink-muted)]">
              <span className="font-mono mr-1" style={{ color: snap.kind.color }}>
                {snap.kind.sigil}
              </span>
              {snap.kind.name}
            </td>
          );
        }
        if (col.kind === 'status') {
          return (
            <td key={col.id} className="px-2.5 py-2 whitespace-nowrap">
              {snap.status ? (
                <span className={snap.statusInactive ? 'text-amber-700 dark:text-amber-400' : 'text-[var(--ink)]'}>
                  {snap.status}
                </span>
              ) : (
                <span className="text-[var(--ink-muted)]">—</span>
              )}
            </td>
          );
        }
        if (col.kind === 'relation') {
          const links = (tables.activeByEntry.get(snap.entry.id) ?? []).filter((l) => {
            if (col.relationTypeId && l.relationTypeId !== col.relationTypeId) return false;
            const rel = tables.relById.get(l.relationTypeId);
            if (rel?.directed) {
              if (col.direction === 'out' && l.fromId !== snap.entry.id) return false;
              if (col.direction === 'in' && l.toId !== snap.entry.id) return false;
            }
            return true;
          });
          if (links.length === 0) {
            return (
              <td key={col.id} className="px-2.5 py-2 text-[var(--ink-muted)]">
                —
              </td>
            );
          }
          return (
            <td key={col.id} className="px-2.5 py-2 max-w-[240px]">
              <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                {links.slice(0, 4).map((l, idx) => {
                  const otherId = l.fromId === snap.entry.id ? l.toId : l.fromId;
                  const other = tables.entriesById.get(otherId);
                  return (
                    <button
                      key={`${otherId}_${idx}`}
                      type="button"
                      onClick={() => onPeekEntry(otherId)}
                      className="text-left text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {other?.name ?? otherId}
                      {l.role && (
                        <span className="text-[var(--ink-muted)]"> ({l.role})</span>
                      )}
                    </button>
                  );
                })}
                {links.length > 4 && (
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    +{links.length - 4} more
                  </span>
                )}
              </div>
            </td>
          );
        }
        if (col.kind === 'degree' || col.kind === 'appearances' || col.kind === 'first_seen' || col.kind === 'last_seen') {
          return (
            <td
              key={col.id}
              className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--ink-muted)] whitespace-nowrap"
            >
              {formatLedgerCellPlain(snap, col, ctx, tables)}
            </td>
          );
        }
        // Custom Field
        const fv = col.fieldId ? snap.fields[col.fieldId] : undefined;
        const plain = formatLedgerCellPlain(snap, col, ctx, tables);
        return (
          <td key={col.id} className="px-2.5 py-2 text-[var(--ink)] max-w-[200px] truncate" title={plain}>
            {fv?.targetId ? (
              <button
                type="button"
                onClick={() => onPeekEntry(fv.targetId!)}
                className="hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                {plain}
              </button>
            ) : (
              plain
            )}
          </td>
        );
      })}
    </tr>
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder="Filter ledger rows…"
            aria-label={`Filter ${widget.title} rows`}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] pl-8 pr-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono tabular-nums text-[11px] text-[var(--ink-muted)]">
            {filteredSnaps.length} {filteredSnaps.length === 1 ? 'row' : 'rows'}
          </span>
          {onUpdateWidget && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColumnPicker((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Columns ({columns.length})
              </button>
              {showColumnPicker && (
                <div className="absolute right-0 top-full mt-1 z-30 w-60 max-h-64 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xl space-y-1">
                  <div className="px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Toggle Ledger Columns
                  </div>
                  {availableQuickCols.map((cand) => {
                    const exists = columns.some((c) => c.id === cand.id);
                    return (
                      <label
                        key={cand.id}
                        className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={exists}
                          onChange={(e) => {
                            const nextCols = e.target.checked
                              ? [...columns, cand]
                              : columns.filter((c) => c.id !== cand.id);
                            if (nextCols.length > 0) {
                              onUpdateWidget({ ledgerColumns: nextCols });
                            }
                          }}
                          className="accent-[var(--accent)]"
                        />
                        <span className="truncate">{cand.label}</span>
                        <span className="ml-auto text-[10px] text-[var(--ink-muted)]">
                          {cand.kind === 'relation' ? 'Link' : cand.kind === 'field' ? 'Field' : ''}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {filteredSnaps.length === 0 ? (
        <EmptyWidgetState message="No rows match your current ledger filter." />
      ) : (
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto rounded-xl border border-[var(--border)]">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[var(--surface-2)] border-b border-[var(--border)]">
              <tr>
                {columns.map((col) => {
                  const isNumeric =
                    col.kind === 'degree' ||
                    col.kind === 'appearances' ||
                    col.kind === 'first_seen' ||
                    col.kind === 'last_seen';
                  const activeSort = sortColId === col.id;
                  return (
                    <th
                      key={col.id}
                      className={`px-2.5 py-2 font-semibold text-[var(--ink-muted)] whitespace-nowrap ${
                        isNumeric ? 'text-right' : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(col.id)}
                        className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer"
                      >
                        <span>{col.label || col.kind}</span>
                        {activeSort &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-[var(--accent)]" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-[var(--accent)]" />
                          ))}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/60 bg-[var(--surface)]">
              {grouped
                ? grouped.map((grp) => {
                    const isCollapsed = Boolean(collapsedGroups[grp.key]);
                    return (
                      <React.Fragment key={grp.key}>
                        <tr className="bg-[var(--surface-2)]/60">
                          <td colSpan={columns.length} className="px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedGroups((prev) => ({
                                  ...prev,
                                  [grp.key]: !prev[grp.key],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] cursor-pointer"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                              <span
                                className="h-2 w-2 rounded-xs"
                                style={{ backgroundColor: grp.color }}
                              />
                              <span>{grp.label}</span>
                              <span className="font-mono tabular-nums text-[11px] font-normal text-[var(--ink-muted)]">
                                ({grp.snapshots.length})
                              </span>
                            </button>
                          </td>
                        </tr>
                        {!isCollapsed && grp.snapshots.map(renderRow)}
                      </React.Fragment>
                    );
                  })
                : filteredSnaps.slice(0, 150).map(renderRow)}
            </tbody>
            {/* Summary Footer */}
            <tfoot className="sticky bottom-0 bg-[var(--surface-2)] border-t border-[var(--border)] text-[11px] font-mono tabular-nums text-[var(--ink-muted)]">
              <tr>
                {columns.map((col, idx) => {
                  if (idx === 0) {
                    return (
                      <td key={col.id} className="px-2.5 py-1.5 font-semibold text-[var(--ink)]">
                        Summary ({filteredSnaps.length})
                      </td>
                    );
                  }
                  if (col.kind === 'degree') {
                    const sum = filteredSnaps.reduce(
                      (acc, s) => acc + (tables.activeByEntry.get(s.entry.id) ?? []).length,
                      0,
                    );
                    const avg = filteredSnaps.length ? (sum / filteredSnaps.length).toFixed(1) : '0';
                    return (
                      <td key={col.id} className="px-2.5 py-1.5 text-right">
                        Avg {avg}
                      </td>
                    );
                  }
                  return <td key={col.id} className="px-2.5 py-1.5" />;
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
