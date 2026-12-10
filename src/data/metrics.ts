import type { UserSettings, WeightEntry, WeightUnit } from './db';

export const KG_TO_LB = 2.20462262185;
export const MIN_WEIGHT_KG = 20;
export const MAX_WEIGHT_KG = 300;
export const MIN_BODY_FAT_PCT = 3;
export const MAX_BODY_FAT_PCT = 60;

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function kgToLb(kg: number): number {
  return kg * KG_TO_LB;
}

export function lbToKg(lb: number): number {
  return lb / KG_TO_LB;
}

export function displayWeight(weightKg: number, unit: WeightUnit, decimals = 1): number {
  const raw = unit === 'lb' ? kgToLb(weightKg) : weightKg;
  return roundTo(raw, decimals);
}

export function formatWeightDelta(deltaKg: number, unit: WeightUnit): string {
  const raw = unit === 'lb' ? kgToLb(deltaKg) : deltaKg;
  const rounded = roundTo(Math.abs(raw), 1);
  return `${rounded.toFixed(1)} ${unit}`;
}

export function toCanonicalKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? lbToKg(value) : value;
}

export function getWeightBounds(unit: WeightUnit): { min: number; max: number } {
  if (unit === 'lb') {
    return {
      min: roundTo(kgToLb(MIN_WEIGHT_KG), 1),
      max: roundTo(kgToLb(MAX_WEIGHT_KG), 1),
    };
  }
  return { min: MIN_WEIGHT_KG, max: MAX_WEIGHT_KG };
}

export function isValidWeightKg(weightKg: number): boolean {
  return Number.isFinite(weightKg) && weightKg >= MIN_WEIGHT_KG && weightKg <= MAX_WEIGHT_KG;
}

export function isValidBodyFatPct(bodyFatPct: number): boolean {
  return (
    Number.isFinite(bodyFatPct) &&
    bodyFatPct >= MIN_BODY_FAT_PCT &&
    bodyFatPct <= MAX_BODY_FAT_PCT
  );
}

export function calculateFatMassKg(weightKg: number, bodyFatPct: number): number {
  return weightKg * (bodyFatPct / 100);
}

export function calculateLeanMassKg(weightKg: number, bodyFatPct: number): number {
  return weightKg - calculateFatMassKg(weightKg, bodyFatPct);
}

export function computeEntryComposition(
  entry: Pick<WeightEntry, 'weightKg' | 'bodyFatPct'>
): { fatMassKg: number | null; leanMassKg: number | null } {
  if (entry.bodyFatPct == null || !Number.isFinite(entry.bodyFatPct)) {
    return { fatMassKg: null, leanMassKg: null };
  }
  const fatMassKg = calculateFatMassKg(entry.weightKg, entry.bodyFatPct);
  const leanMassKg = entry.weightKg - fatMassKg;
  return { fatMassKg, leanMassKg };
}

/**
 * Returns local Monday 00:00:00.000 for the week containing `date`.
 */
export function getWeekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getWeekKey(date: Date): string {
  const start = getWeekStart(date);
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface WeeklySummary {
  weekKey: string;
  weekStart: Date;
  weekEnd: Date;
  entryCount: number;
  avgWeightKg: number;
  avgBodyFatPct: number | null;
  avgFatMassKg: number | null;
  avgLeanMassKg: number | null;
  entries: WeightEntry[];
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function sortEntriesDesc(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
  );
}

export function sortEntriesAsc(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  );
}

export function computeWeeklySummaries(entries: WeightEntry[]): WeeklySummary[] {
  const grouped = new Map<string, { weekStart: Date; entries: WeightEntry[] }>();

  for (const entry of sortEntriesDesc(entries)) {
    const dt = new Date(entry.recordedAt);
    if (Number.isNaN(dt.getTime())) continue;
    const weekStart = getWeekStart(dt);
    const key = getWeekKey(dt);
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.entries.push(entry);
    } else {
      grouped.set(key, { weekStart, entries: [entry] });
    }
  }

  const summaries: WeeklySummary[] = [];
  for (const [weekKey, { weekStart, entries: weekEntries }] of grouped.entries()) {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const weights = weekEntries.map((e) => e.weightKg);
    const bodyFats = weekEntries
      .map((e) => e.bodyFatPct)
      .filter((v): v is number => v != null && Number.isFinite(v));

    const fatMasses: number[] = [];
    const leanMasses: number[] = [];
    for (const e of weekEntries) {
      const comp = computeEntryComposition(e);
      if (comp.fatMassKg != null && comp.leanMassKg != null) {
        fatMasses.push(comp.fatMassKg);
        leanMasses.push(comp.leanMassKg);
      }
    }

    summaries.push({
      weekKey,
      weekStart,
      weekEnd,
      entryCount: weekEntries.length,
      avgWeightKg: average(weights) ?? 0,
      avgBodyFatPct: average(bodyFats),
      avgFatMassKg: average(fatMasses),
      avgLeanMassKg: average(leanMasses),
      entries: weekEntries,
    });
  }

  summaries.sort((a, b) => b.weekStart.getTime() - a.weekStart.getTime());
  return summaries;
}

export interface WeekComparison {
  currentWeek: WeeklySummary | null;
  previousWeek: WeeklySummary | null;
  weightDeltaKg: number | null;
  bodyFatDeltaPct: number | null;
  fatMassDeltaKg: number | null;
  leanMassDeltaKg: number | null;
}

export function computeWeekComparison(
  entries: WeightEntry[],
  referenceDate = new Date()
): WeekComparison {
  const summaries = computeWeeklySummaries(entries);
  const currentKey = getWeekKey(referenceDate);
  const prevRef = new Date(getWeekStart(referenceDate));
  prevRef.setDate(prevRef.getDate() - 7);
  const prevKey = getWeekKey(prevRef);

  const currentWeek = summaries.find((s) => s.weekKey === currentKey) ?? null;
  const previousWeek = summaries.find((s) => s.weekKey === prevKey) ?? null;

  const weightDeltaKg =
    currentWeek && previousWeek ? currentWeek.avgWeightKg - previousWeek.avgWeightKg : null;
  const bodyFatDeltaPct =
    currentWeek?.avgBodyFatPct != null && previousWeek?.avgBodyFatPct != null
      ? currentWeek.avgBodyFatPct - previousWeek.avgBodyFatPct
      : null;
  const fatMassDeltaKg =
    currentWeek?.avgFatMassKg != null && previousWeek?.avgFatMassKg != null
      ? currentWeek.avgFatMassKg - previousWeek.avgFatMassKg
      : null;
  const leanMassDeltaKg =
    currentWeek?.avgLeanMassKg != null && previousWeek?.avgLeanMassKg != null
      ? currentWeek.avgLeanMassKg - previousWeek.avgLeanMassKg
      : null;

  return {
    currentWeek,
    previousWeek,
    weightDeltaKg,
    bodyFatDeltaPct,
    fatMassDeltaKg,
    leanMassDeltaKg,
  };
}

export interface LatestDelta {
  latest: WeightEntry | null;
  previous: WeightEntry | null;
  weightDeltaKg: number | null;
  bodyFatDeltaPct: number | null;
  isToday: boolean;
}

export function computeLatestDelta(
  entries: WeightEntry[],
  referenceDate = new Date()
): LatestDelta {
  const sorted = sortEntriesDesc(entries);
  const latest = sorted[0] ?? null;
  const previous = sorted[1] ?? null;

  if (!latest) {
    return {
      latest: null,
      previous: null,
      weightDeltaKg: null,
      bodyFatDeltaPct: null,
      isToday: false,
    };
  }

  const isToday = getDayKey(new Date(latest.recordedAt)) === getDayKey(referenceDate);
  const weightDeltaKg = previous ? latest.weightKg - previous.weightKg : null;

  let bodyFatDeltaPct: number | null = null;
  if (latest.bodyFatPct != null) {
    const prevWithFat = sorted.slice(1).find((e) => e.bodyFatPct != null);
    if (prevWithFat?.bodyFatPct != null) {
      bodyFatDeltaPct = latest.bodyFatPct - prevWithFat.bodyFatPct;
    }
  }

  return {
    latest,
    previous,
    weightDeltaKg,
    bodyFatDeltaPct,
    isToday,
  };
}

export interface GoalProgress {
  progress: number; // 0..1
  remainingKg: number;
  reached: boolean;
  startWeightKg: number;
  currentWeightKg: number;
  goalWeightKg: number;
}

export function computeWeightGoalProgress(
  entries: WeightEntry[],
  settings: Pick<UserSettings, 'goalWeightKg'>
): GoalProgress | null {
  if (settings.goalWeightKg == null || entries.length === 0) {
    return null;
  }

  const asc = sortEntriesAsc(entries);
  const startWeightKg = asc[0].weightKg;
  const currentWeightKg = asc[asc.length - 1].weightKg;
  const goalWeightKg = settings.goalWeightKg;
  const totalDelta = goalWeightKg - startWeightKg;

  if (Math.abs(totalDelta) < 0.05) {
    const reached = Math.abs(currentWeightKg - goalWeightKg) < 0.05;
    return {
      progress: reached ? 1 : 0,
      remainingKg: currentWeightKg - goalWeightKg,
      reached,
      startWeightKg,
      currentWeightKg,
      goalWeightKg,
    };
  }

  const completed = currentWeightKg - startWeightKg;
  const rawRatio = completed / totalDelta;
  const progress = Math.max(0, Math.min(1, rawRatio));
  const remainingKg = currentWeightKg - goalWeightKg;
  const reached = totalDelta < 0 ? currentWeightKg <= goalWeightKg : currentWeightKg >= goalWeightKg;

  return {
    progress: reached ? 1 : progress,
    remainingKg,
    reached,
    startWeightKg,
    currentWeightKg,
    goalWeightKg,
  };
}

export interface BodyFatGoalProgress {
  progress: number;
  remainingPct: number;
  reached: boolean;
  startPct: number;
  currentPct: number;
  goalPct: number;
}

export function computeBodyFatGoalProgress(
  entries: WeightEntry[],
  settings: Pick<UserSettings, 'goalBodyFatPct'>
): BodyFatGoalProgress | null {
  if (settings.goalBodyFatPct == null) return null;
  const withFat = sortEntriesAsc(entries).filter(
    (e): e is WeightEntry & { bodyFatPct: number } =>
      e.bodyFatPct != null && Number.isFinite(e.bodyFatPct)
  );
  if (withFat.length === 0) return null;

  const startPct = withFat[0].bodyFatPct;
  const currentPct = withFat[withFat.length - 1].bodyFatPct;
  const goalPct = settings.goalBodyFatPct;
  const totalDelta = goalPct - startPct;

  if (Math.abs(totalDelta) < 0.05) {
    const reached = Math.abs(currentPct - goalPct) < 0.05;
    return {
      progress: reached ? 1 : 0,
      remainingPct: currentPct - goalPct,
      reached,
      startPct,
      currentPct,
      goalPct,
    };
  }

  const rawRatio = (currentPct - startPct) / totalDelta;
  const progress = Math.max(0, Math.min(1, rawRatio));
  const remainingPct = currentPct - goalPct;
  const reached = totalDelta < 0 ? currentPct <= goalPct : currentPct >= goalPct;

  return {
    progress: reached ? 1 : progress,
    remainingPct,
    reached,
    startPct,
    currentPct,
    goalPct,
  };
}

export interface DailyMetricPoint {
  dateKey: string;
  timestamp: number;
  weightKg: number;
  bodyFatPct: number | null;
  fatMassKg: number | null;
  leanMassKg: number | null;
  ma7WeightKg: number;
  ma7BodyFatPct: number | null;
  ma7FatMassKg: number | null;
  ma7LeanMassKg: number | null;
}

/**
 * Aggregates multiple same-day readings by daily mean and computes a 7-day rolling window average.
 */
export function computeDailySeriesWithMovingAverage(
  entries: WeightEntry[],
  windowDays = 7
): DailyMetricPoint[] {
  const byDay = new Map<string, WeightEntry[]>();
  for (const entry of sortEntriesAsc(entries)) {
    const dt = new Date(entry.recordedAt);
    if (Number.isNaN(dt.getTime())) continue;
    const key = getDayKey(dt);
    const list = byDay.get(key);
    if (list) list.push(entry);
    else byDay.set(key, [entry]);
  }

  const daily = Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, dayEntries]) => {
      const [y, m, d] = dateKey.split('-').map(Number);
      const timestamp = new Date(y, m - 1, d, 12, 0, 0).getTime();
      const weightKg = average(dayEntries.map((e) => e.weightKg)) ?? 0;
      const fats = dayEntries
        .map((e) => e.bodyFatPct)
        .filter((v): v is number => v != null && Number.isFinite(v));
      const bodyFatPct = average(fats);
      const fatMassKg = bodyFatPct != null ? calculateFatMassKg(weightKg, bodyFatPct) : null;
      const leanMassKg = fatMassKg != null ? weightKg - fatMassKg : null;

      return {
        dateKey,
        timestamp,
        weightKg,
        bodyFatPct,
        fatMassKg,
        leanMassKg,
      };
    });

  const windowMs = (windowDays - 1) * 24 * 60 * 60 * 1000;

  return daily.map((point, index) => {
    const minTs = point.timestamp - windowMs;
    const windowPoints = daily
      .slice(0, index + 1)
      .filter((p) => p.timestamp >= minTs);

    const ma7WeightKg = average(windowPoints.map((p) => p.weightKg)) ?? point.weightKg;
    const ma7BodyFatPct = average(
      windowPoints.map((p) => p.bodyFatPct).filter((v): v is number => v != null)
    );
    const ma7FatMassKg = average(
      windowPoints.map((p) => p.fatMassKg).filter((v): v is number => v != null)
    );
    const ma7LeanMassKg = average(
      windowPoints.map((p) => p.leanMassKg).filter((v): v is number => v != null)
    );

    return {
      ...point,
      ma7WeightKg,
      ma7BodyFatPct,
      ma7FatMassKg,
      ma7LeanMassKg,
    };
  });
}

export type ChartRange = '1W' | '1M' | '3M' | '1Y' | 'ALL';

export function filterDailySeriesByRange(
  series: DailyMetricPoint[],
  range: ChartRange,
  referenceDate = new Date()
): DailyMetricPoint[] {
  if (range === 'ALL' || series.length === 0) return series;

  const cutoff = new Date(referenceDate);
  cutoff.setHours(0, 0, 0, 0);
  if (range === '1W') cutoff.setDate(cutoff.getDate() - 7);
  else if (range === '1M') cutoff.setMonth(cutoff.getMonth() - 1);
  else if (range === '3M') cutoff.setMonth(cutoff.getMonth() - 3);
  else if (range === '1Y') cutoff.setFullYear(cutoff.getFullYear() - 1);

  const minTs = cutoff.getTime();
  return series.filter((pt) => pt.timestamp >= minTs);
}

export function formatWeekHeaderLabel(weekStart: Date): string {
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const startStr = weekStart.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const endStr = weekEnd.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${startStr} – ${endStr}`;
}
