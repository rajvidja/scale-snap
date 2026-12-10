import { describe, expect, it } from 'vitest';
import type { WeightEntry } from './db';
import {
  calculateFatMassKg,
  calculateLeanMassKg,
  computeBodyFatGoalProgress,
  computeDailySeriesWithMovingAverage,
  computeLatestDelta,
  computeWeekComparison,
  computeWeeklySummaries,
  computeWeightGoalProgress,
  displayWeight,
  filterDailySeriesByRange,
  kgToLb,
  lbToKg,
} from './metrics';

function makeEntry(
  id: number,
  weightKg: number,
  recordedAt: string,
  bodyFatPct: number | null = null
): WeightEntry {
  return {
    id,
    weightKg,
    bodyFatPct,
    recordedAt,
    source: 'manual',
    note: '',
    createdAt: recordedAt,
  };
}

describe('fat mass and lean mass calculations', () => {
  it('computes fat mass and lean mass accurately', () => {
    const fat = calculateFatMassKg(80, 20);
    const lean = calculateLeanMassKg(80, 20);
    expect(fat).toBeCloseTo(16, 4);
    expect(lean).toBeCloseTo(64, 4);
    expect(fat + lean).toBeCloseTo(80, 6);
  });

  it('converts between kg and lb consistently', () => {
    const lb = kgToLb(75);
    expect(lb).toBeCloseTo(165.3467, 3);
    expect(lbToKg(lb)).toBeCloseTo(75, 6);
    expect(displayWeight(75, 'lb', 1)).toBe(165.3);
    expect(displayWeight(75, 'kg', 1)).toBe(75);
  });
});

describe('weekly averages and week-over-week comparison', () => {
  it('groups entries into Monday-start weeks and computes averages', () => {
    const entries: WeightEntry[] = [
      // Week of Dec 7, 2026 (Mon Dec 7 - Sun Dec 13)
      makeEntry(1, 74.0, '2026-12-08T08:00:00', 18.0),
      makeEntry(2, 73.6, '2026-12-10T08:00:00', 17.6),
      // Week of Nov 30, 2026 (Mon Nov 30 - Sun Dec 6)
      makeEntry(3, 74.6, '2026-12-01T08:00:00', 18.6),
      makeEntry(4, 74.2, '2026-12-04T08:00:00', 18.2),
    ];

    const summaries = computeWeeklySummaries(entries);
    expect(summaries).toHaveLength(2);
    expect(summaries[0].weekKey).toBe('2026-12-07');
    expect(summaries[0].avgWeightKg).toBeCloseTo(73.8, 3);
    expect(summaries[0].avgBodyFatPct).toBeCloseTo(17.8, 3);
    expect(summaries[0].avgFatMassKg).toBeCloseTo((74.0 * 0.18 + 73.6 * 0.176) / 2, 3);
    expect(summaries[0].avgLeanMassKg).toBeCloseTo((74.0 * 0.82 + 73.6 * 0.824) / 2, 3);

    expect(summaries[1].weekKey).toBe('2026-11-30');
    expect(summaries[1].avgWeightKg).toBeCloseTo(74.4, 3);
  });

  it('computes week-over-week deltas correctly', () => {
    const entries: WeightEntry[] = [
      makeEntry(1, 73.8, '2026-12-10T08:00:00', 17.8),
      makeEntry(2, 74.4, '2026-12-03T08:00:00', 18.4),
    ];

    const cmp = computeWeekComparison(entries, new Date('2026-12-10T12:00:00'));
    expect(cmp.currentWeek?.avgWeightKg).toBeCloseTo(73.8, 3);
    expect(cmp.previousWeek?.avgWeightKg).toBeCloseTo(74.4, 3);
    expect(cmp.weightDeltaKg).toBeCloseTo(-0.6, 3);
    expect(cmp.bodyFatDeltaPct).toBeCloseTo(-0.6, 3);
  });

  it('handles entries where some lack body fat %', () => {
    const entries: WeightEntry[] = [
      makeEntry(1, 73.0, '2026-12-10T08:00:00', null),
      makeEntry(2, 74.0, '2026-12-09T08:00:00', 20.0),
    ];

    const summaries = computeWeeklySummaries(entries);
    expect(summaries[0].avgWeightKg).toBeCloseTo(73.5, 3);
    expect(summaries[0].avgBodyFatPct).toBeCloseTo(20.0, 3);
    expect(summaries[0].avgFatMassKg).toBeCloseTo(14.8, 3);
    expect(summaries[0].avgLeanMassKg).toBeCloseTo(59.2, 3);
  });
});

describe('latest delta, goal progress, and 7-day moving average', () => {
  it('computes delta vs previous entry and checks if latest is today', () => {
    const entries: WeightEntry[] = [
      makeEntry(1, 75.0, '2026-12-09T08:00:00', 19.0),
      makeEntry(2, 74.5, '2026-12-10T08:00:00', 18.7),
    ];
    const delta = computeLatestDelta(entries, new Date('2026-12-10T21:00:00'));
    expect(delta.isToday).toBe(true);
    expect(delta.weightDeltaKg).toBeCloseTo(-0.5, 3);
    expect(delta.bodyFatDeltaPct).toBeCloseTo(-0.3, 3);
  });

  it('computes goal progress toward weight and body fat goals', () => {
    const entries: WeightEntry[] = [
      makeEntry(1, 80.0, '2026-12-01T08:00:00', 22.0),
      makeEntry(2, 75.0, '2026-12-10T08:00:00', 19.0),
    ];
    const progress = computeWeightGoalProgress(entries, { goalWeightKg: 70.0 });
    expect(progress).not.toBeNull();
    expect(progress?.progress).toBeCloseTo(0.5, 3);
    expect(progress?.remainingKg).toBeCloseTo(5.0, 3);
    expect(progress?.reached).toBe(false);

    const bfProgress = computeBodyFatGoalProgress(entries, { goalBodyFatPct: 16.0 });
    expect(bfProgress).not.toBeNull();
    expect(bfProgress?.progress).toBeCloseTo(0.5, 3);
    expect(bfProgress?.remainingPct).toBeCloseTo(3.0, 3);
    expect(bfProgress?.reached).toBe(false);
  });

  it('computes 7-day rolling average over daily series', () => {
    const entries: WeightEntry[] = [
      makeEntry(1, 76.0, '2026-12-01T08:00:00'),
      makeEntry(2, 75.0, '2026-12-02T08:00:00'),
      makeEntry(3, 74.0, '2026-12-03T08:00:00'),
    ];
    const series = computeDailySeriesWithMovingAverage(entries, 7);
    expect(series).toHaveLength(3);
    expect(series[0].ma7WeightKg).toBeCloseTo(76.0, 3);
    expect(series[2].ma7WeightKg).toBeCloseTo(75.0, 3);
  });

  it('filters daily series by 1W, 1M, and ALL ranges', () => {
    const entries: WeightEntry[] = [
      makeEntry(1, 78.0, '2026-10-01T08:00:00'),
      makeEntry(2, 76.0, '2026-11-20T08:00:00'),
      makeEntry(3, 75.0, '2026-12-08T08:00:00'),
      makeEntry(4, 74.5, '2026-12-10T08:00:00'),
    ];
    const series = computeDailySeriesWithMovingAverage(entries, 7);
    const ref = new Date('2026-12-10T18:00:00');
    expect(filterDailySeriesByRange(series, '1W', ref)).toHaveLength(2);
    expect(filterDailySeriesByRange(series, '1M', ref)).toHaveLength(3);
    expect(filterDailySeriesByRange(series, 'ALL', ref)).toHaveLength(4);
  });
});
