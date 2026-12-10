import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { UserSettings, WeightEntry } from '../../data/db';
import {
  computeDailySeriesWithMovingAverage,
  computeWeekComparison,
  displayWeight,
  filterDailySeriesByRange,
  kgToLb,
  roundTo,
  type ChartRange,
} from '../../data/metrics';
import { DirectionalBadge } from '../../ui/components/DirectionalBadge';
import { hapticTap } from '../../ui/utils/haptics';

type MetricKey = 'weight' | 'bodyFat' | 'fatMass' | 'leanMass';

const METRICS: Array<{ id: MetricKey; label: string }> = [
  { id: 'weight', label: 'Weight' },
  { id: 'bodyFat', label: 'Fat %' },
  { id: 'fatMass', label: 'Fat' },
  { id: 'leanMass', label: 'Lean' },
];

const RANGES: Array<{ id: ChartRange; label: string }> = [
  { id: '1W', label: '1W' },
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '1Y', label: '1Y' },
  { id: 'ALL', label: 'All' },
];

interface TrendsScreenProps {
  entries: WeightEntry[];
  settings: UserSettings;
  onGoToToday: () => void;
}

interface ChartDatum {
  dateKey: string;
  label: string;
  daily: number;
  ma7: number;
}

interface MiniSparklineProps {
  values: number[];
  gradientId: string;
}

function MiniOrangeSparkline({ values, gradientId }: MiniSparklineProps) {
  if (values.length === 0) {
    return <div style={{ height: '56px' }} aria-hidden="true" />;
  }

  const w = 220;
  const h = 56;
  const padX = 8;
  const padY = 8;

  const pts = values.length === 1 ? [values[0], values[0]] : values;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(0.2, max - min);

  const coords = pts.map((v, idx) => {
    const x = padX + (idx / (pts.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return { x, y };
  });

  const lineD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height="56"
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F07A2A" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#F07A2A" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradientId})`} />
      <path
        d={lineD}
        fill="none"
        stroke="#F07A2A"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {values.length > 1 &&
        coords.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={idx === coords.length - 1 ? 4 : 2.5}
            fill="#F07A2A"
            stroke="var(--bg-cell)"
            strokeWidth={1.5}
          />
        ))}
    </svg>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number; dataKey?: string; payload?: ChartDatum }>;
  unitLabel: string;
}

function PillTooltip({ active, payload, unitLabel }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const maEntry = payload.find((p) => p.dataKey === 'ma7') ?? payload[0];
  if (maEntry?.value == null) return null;
  const datum = maEntry.payload;

  return (
    <div
      style={{
        background: 'var(--tooltip-bg)',
        color: 'var(--tooltip-text)',
        borderRadius: '999px',
        padding: '6px 12px',
        fontSize: '13px',
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {Number(maEntry.value).toFixed(1)} {unitLabel}
      {datum?.daily != null && Math.abs(datum.daily - Number(maEntry.value)) >= 0.05
        ? ` · ${datum.daily.toFixed(1)}`
        : ''}
    </div>
  );
}

export function TrendsScreen({ entries, settings, onGoToToday }: TrendsScreenProps) {
  const { unit } = settings;
  const [metric, setMetric] = useState<MetricKey>('weight');
  const [range, setRange] = useState<ChartRange>('1M');
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const weekCmp = useMemo(() => computeWeekComparison(entries), [entries]);
  const fullSeries = useMemo(() => computeDailySeriesWithMovingAverage(entries, 7), [entries]);
  const rangedSeries = useMemo(
    () => filterDailySeriesByRange(fullSeries, range),
    [fullSeries, range]
  );

  const chartData = useMemo<ChartDatum[]>(() => {
    const out: ChartDatum[] = [];
    for (const pt of rangedSeries) {
      let rawDaily: number | null = null;
      let rawMa7: number | null = null;

      if (metric === 'weight') {
        rawDaily = displayWeight(pt.weightKg, unit, 1);
        rawMa7 = displayWeight(pt.ma7WeightKg, unit, 1);
      } else if (metric === 'bodyFat') {
        rawDaily = pt.bodyFatPct != null ? roundTo(pt.bodyFatPct, 1) : null;
        rawMa7 = pt.ma7BodyFatPct != null ? roundTo(pt.ma7BodyFatPct, 1) : null;
      } else if (metric === 'fatMass') {
        rawDaily = pt.fatMassKg != null ? displayWeight(pt.fatMassKg, unit, 1) : null;
        rawMa7 = pt.ma7FatMassKg != null ? displayWeight(pt.ma7FatMassKg, unit, 1) : null;
      } else if (metric === 'leanMass') {
        rawDaily = pt.leanMassKg != null ? displayWeight(pt.leanMassKg, unit, 1) : null;
        rawMa7 = pt.ma7LeanMassKg != null ? displayWeight(pt.ma7LeanMassKg, unit, 1) : null;
      }

      if (rawDaily != null && rawMa7 != null) {
        const [y, m, d] = pt.dateKey.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        out.push({
          dateKey: pt.dateKey,
          label: dt.toLocaleDateString([], { month: 'short', day: 'numeric' }),
          daily: rawDaily,
          ma7: rawMa7,
        });
      }
    }
    return out;
  }, [rangedSeries, metric, unit]);

  const metricUnitLabel = metric === 'bodyFat' ? '%' : unit;
  const metricFullTitle =
    metric === 'weight'
      ? 'Weight'
      : metric === 'bodyFat'
        ? 'Body Fat %'
        : metric === 'fatMass'
          ? 'Fat Mass'
          : 'Lean Mass';

  const convertDelta = (kgDelta: number | null): number | null => {
    if (kgDelta == null) return null;
    return unit === 'lb' ? kgToLb(kgDelta) : kgDelta;
  };

  const yDomain = useMemo<[number, number]>(() => {
    if (chartData.length === 0) return [0, 100];
    let min = Infinity;
    let max = -Infinity;
    for (const d of chartData) {
      min = Math.min(min, d.daily, d.ma7);
      max = Math.max(max, d.daily, d.ma7);
    }
    const span = Math.max(1, max - min);
    const pad = Math.max(0.5, span * 0.18);
    return [Math.floor((min - pad) * 2) / 2, Math.ceil((max + pad) * 2) / 2];
  }, [chartData]);

  const latestChartPoint = chartData[chartData.length - 1] ?? null;

  // Weekly sparklines from current week's daily series (ascending)
  const currentWeekSeries = useMemo(() => {
    if (!weekCmp.currentWeek) return [];
    return [...weekCmp.currentWeek.entries].sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
    );
  }, [weekCmp.currentWeek]);

  const weekDateMeta = weekCmp.currentWeek
    ? weekCmp.currentWeek.weekStart.toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="t-screen-title">Trends</h1>
      </header>

      <div className="stack">
        {entries.length === 0 ? (
          <section className="card">
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
              <div className="hero-badge" aria-hidden="true">
                <TrendingUp size={22} strokeWidth={2.2} />
              </div>
              <h2 className="t-title-2">No trend data yet</h2>
              <p className="t-subhead t-secondary" style={{ margin: 0 }}>
                Scan or log your first reading on Today to see your 7-day moving average and fat
                vs. lean mass trends.
              </p>
              <button
                type="button"
                className="btn btn--prominent"
                onClick={() => {
                  hapticTap();
                  onGoToToday();
                }}
              >
                Go to Today
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Main Trend Chart Card */}
            <section className="card" aria-label={`${metricFullTitle} trend chart`}>
              {/* Metric selector */}
              <div
                role="group"
                aria-label="Chart metric"
                className="pill-track"
                style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginBottom: '16px' }}
              >
                {METRICS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className="pill-option"
                    aria-pressed={metric === id}
                    onClick={() => {
                      hapticTap();
                      setMetric(id);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Headline */}
              <div style={{ marginBottom: '12px' }}>
                <div className="t-footnote t-secondary">{metricFullTitle} · 7-Day Average</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span className="t-title-1 t-numeric" style={{ fontSize: '2rem', fontWeight: 800 }}>
                    {latestChartPoint ? latestChartPoint.ma7.toFixed(1) : '—'}
                  </span>
                  {latestChartPoint && (
                    <span className="t-subhead t-secondary">{metricUnitLabel}</span>
                  )}
                </div>
              </div>

              {chartData.length === 0 ? (
                <p className="t-subhead t-secondary" style={{ margin: '16px 0' }}>
                  No {metricFullTitle.toLowerCase()} readings in this range yet.
                </p>
              ) : (
                <>
                  <div
                    style={{ width: '100%', height: '240px' }}
                    role="img"
                    aria-label={`${metricFullTitle} chart over ${range} with ${chartData.length} daily points. Latest 7-day average is ${latestChartPoint?.ma7.toFixed(1)} ${metricUnitLabel}.`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={chartData}
                        margin={{ top: 12, right: 10, bottom: 4, left: -16 }}
                      >
                        <defs>
                          <linearGradient id="orangeAreaFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#F07A2A" stopOpacity={0.28} />
                            <stop offset="100%" stopColor="#F07A2A" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="var(--separator)"
                          strokeDasharray="2 4"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: 'var(--label-muted)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={24}
                        />
                        <YAxis
                          domain={yDomain}
                          tick={{ fill: 'var(--label-muted)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={46}
                        />
                        <Tooltip
                          cursor={{ stroke: 'var(--label-muted)', strokeDasharray: '3 3' }}
                          content={<PillTooltip unitLabel={metricUnitLabel} />}
                        />
                        <Scatter
                          name="daily"
                          dataKey="daily"
                          fill="var(--label-muted)"
                          isAnimationActive={!reducedMotion}
                        />
                        <Area
                          type="monotone"
                          name="ma7"
                          dataKey="ma7"
                          stroke="#F07A2A"
                          strokeWidth={3}
                          fill="url(#orangeAreaFill)"
                          dot={false}
                          activeDot={{
                            r: 6,
                            fill: '#F07A2A',
                            stroke: '#FFFFFF',
                            strokeWidth: 3,
                          }}
                          isAnimationActive={!reducedMotion}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Legend */}
                  <div
                    style={{
                      display: 'flex',
                      gap: '16px',
                      marginTop: '8px',
                      marginBottom: '14px',
                      fontSize: 'var(--text-caption-1)',
                      color: 'var(--label-2)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '16px',
                          height: '3px',
                          borderRadius: '2px',
                          background: '#F07A2A',
                          display: 'inline-block',
                        }}
                      />
                      7-Day Moving Avg
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: 'var(--label-muted)',
                          display: 'inline-block',
                        }}
                      />
                      Daily Reading
                    </span>
                  </div>
                </>
              )}

              {/* Range selector BELOW chart */}
              <div
                role="group"
                aria-label="Time range"
                className="pill-track"
                style={{
                  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                  background: 'var(--bg)',
                }}
              >
                {RANGES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className="pill-option"
                    aria-pressed={range === id}
                    onClick={() => {
                      hapticTap();
                      setRange(id);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {/* Weekly Summary Cards */}
            {weekCmp.currentWeek && (
              <div className="metrics-grid">
                {/* Weight Weekly Card */}
                <section className="card" aria-label="Weekly weight summary">
                  <MiniOrangeSparkline
                    values={currentWeekSeries.map((e) => displayWeight(e.weightKg, unit, 1))}
                    gradientId="wk-weight"
                  />
                  <div
                    className="t-numeric"
                    style={{ fontSize: '1.625rem', fontWeight: 800, marginTop: '10px', lineHeight: 1.15 }}
                  >
                    {displayWeight(weekCmp.currentWeek.avgWeightKg, unit, 1).toFixed(1)}{' '}
                    <span className="t-subhead t-secondary">{unit}</span>
                  </div>
                  <div style={{ marginTop: '6px', minHeight: '20px' }}>
                    {weekCmp.weightDeltaKg != null ? (
                      <DirectionalBadge
                        variant="inline"
                        delta={convertDelta(weekCmp.weightDeltaKg)}
                        unitLabel={unit}
                        contextLabel="vs last week"
                      />
                    ) : (
                      <span className="t-caption-1 t-secondary">Weekly average</span>
                    )}
                  </div>
                  <div className="t-caption-1 t-secondary" style={{ marginTop: '8px' }}>
                    {weekDateMeta}
                    {weekCmp.currentWeek.avgBodyFatPct != null
                      ? ` · Body fat ${weekCmp.currentWeek.avgBodyFatPct.toFixed(1)}%`
                      : ''}
                  </div>
                </section>

                {/* Body Fat % Weekly Card */}
                <section className="card" aria-label="Weekly body fat summary">
                  <MiniOrangeSparkline
                    values={currentWeekSeries
                      .map((e) => e.bodyFatPct)
                      .filter((v): v is number => v != null)}
                    gradientId="wk-fatpct"
                  />
                  <div
                    className="t-numeric"
                    style={{ fontSize: '1.625rem', fontWeight: 800, marginTop: '10px', lineHeight: 1.15 }}
                  >
                    {weekCmp.currentWeek.avgBodyFatPct != null
                      ? `${weekCmp.currentWeek.avgBodyFatPct.toFixed(1)}%`
                      : '—'}
                  </div>
                  <div style={{ marginTop: '6px', minHeight: '20px' }}>
                    {weekCmp.bodyFatDeltaPct != null ? (
                      <DirectionalBadge
                        variant="inline"
                        delta={weekCmp.bodyFatDeltaPct}
                        unitLabel="%"
                        contextLabel="vs last week"
                      />
                    ) : (
                      <span className="t-caption-1 t-secondary">Body fat avg</span>
                    )}
                  </div>
                  <div className="t-caption-1 t-secondary" style={{ marginTop: '8px' }}>
                    {weekDateMeta} · {weekCmp.currentWeek.entryCount}{' '}
                    {weekCmp.currentWeek.entryCount === 1 ? 'log' : 'logs'}
                  </div>
                </section>

                {/* Fat Mass Weekly Card */}
                <section className="card" aria-label="Weekly fat mass summary">
                  <MiniOrangeSparkline
                    values={currentWeekSeries
                      .filter((e) => e.bodyFatPct != null)
                      .map((e) => displayWeight(e.weightKg * ((e.bodyFatPct ?? 0) / 100), unit, 1))}
                    gradientId="wk-fatmass"
                  />
                  <div
                    className="t-numeric"
                    style={{ fontSize: '1.625rem', fontWeight: 800, marginTop: '10px', lineHeight: 1.15 }}
                  >
                    {weekCmp.currentWeek.avgFatMassKg != null ? (
                      <>
                        {displayWeight(weekCmp.currentWeek.avgFatMassKg, unit, 1).toFixed(1)}{' '}
                        <span className="t-subhead t-secondary">{unit}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </div>
                  <div style={{ marginTop: '6px', minHeight: '20px' }}>
                    {weekCmp.fatMassDeltaKg != null ? (
                      <DirectionalBadge
                        variant="inline"
                        delta={convertDelta(weekCmp.fatMassDeltaKg)}
                        unitLabel={unit}
                        contextLabel="vs last week"
                        downIsGood={true}
                      />
                    ) : (
                      <span className="t-caption-1 t-secondary">Fat mass avg</span>
                    )}
                  </div>
                  <div className="t-caption-1 t-secondary" style={{ marginTop: '8px' }}>
                    {weekDateMeta} · Fat mass
                  </div>
                </section>

                {/* Lean Mass Weekly Card */}
                <section className="card" aria-label="Weekly lean mass summary">
                  <MiniOrangeSparkline
                    values={currentWeekSeries
                      .filter((e) => e.bodyFatPct != null)
                      .map((e) =>
                        displayWeight(e.weightKg * (1 - (e.bodyFatPct ?? 0) / 100), unit, 1)
                      )}
                    gradientId="wk-leanmass"
                  />
                  <div
                    className="t-numeric"
                    style={{ fontSize: '1.625rem', fontWeight: 800, marginTop: '10px', lineHeight: 1.15 }}
                  >
                    {weekCmp.currentWeek.avgLeanMassKg != null ? (
                      <>
                        {displayWeight(weekCmp.currentWeek.avgLeanMassKg, unit, 1).toFixed(1)}{' '}
                        <span className="t-subhead t-secondary">{unit}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </div>
                  <div style={{ marginTop: '6px', minHeight: '20px' }}>
                    {weekCmp.leanMassDeltaKg != null ? (
                      <DirectionalBadge
                        variant="inline"
                        delta={convertDelta(weekCmp.leanMassDeltaKg)}
                        unitLabel={unit}
                        contextLabel="vs last week"
                        downIsGood={false}
                      />
                    ) : (
                      <span className="t-caption-1 t-secondary">Lean mass avg</span>
                    )}
                  </div>
                  <div className="t-caption-1 t-secondary" style={{ marginTop: '8px' }}>
                    {weekDateMeta} · Lean mass
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
