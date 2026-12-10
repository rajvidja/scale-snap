import { describe, expect, it } from 'vitest';
import type { WeightEntry } from './db';
import {
  exportEntriesToCsv,
  isMonthlyBackupDue,
  parseEntriesFromCsv,
} from './csvBackup';

describe('csvBackup', () => {
  it('round-trips entries through CSV export and import, preserving commas/quotes', () => {
    const entries: WeightEntry[] = [
      {
        id: 1,
        recordedAt: '2026-12-10T08:00:00.000Z',
        weightKg: 72.4,
        bodyFatPct: 18.2,
        source: 'scan',
        note: 'Morning, fasted "dry"',
        createdAt: '2026-12-10T08:00:00.000Z',
      },
      {
        id: 2,
        recordedAt: '2026-12-11T08:00:00.000Z',
        weightKg: 72.1,
        bodyFatPct: null,
        source: 'manual',
        note: '',
        createdAt: '2026-12-11T08:00:00.000Z',
      },
    ];

    const csv = exportEntriesToCsv(entries);
    const parsed = parseEntriesFromCsv(csv);

    expect(parsed.skippedCount).toBe(0);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0].weightKg).toBe(72.4);
    expect(parsed.entries[0].bodyFatPct).toBe(18.2);
    expect(parsed.entries[0].source).toBe('scan');
    expect(parsed.entries[0].note).toBe('Morning, fasted "dry"');
    expect(parsed.entries[1].bodyFatPct).toBeNull();
  });

  it('skips malformed or out-of-range CSV rows safely', () => {
    const badCsv = [
      'recordedAt,weightKg,bodyFatPct,source,note',
      'not-a-date,72.4,18.0,manual,bad',
      '2026-12-10T08:00:00.000Z,5.0,18.0,manual,too light',
      '2026-12-10T08:00:00.000Z,72.4,18.0,manual,valid',
    ].join('\n');

    const parsed = parseEntriesFromCsv(badCsv);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.skippedCount).toBe(2);
    expect(parsed.entries[0].note).toBe('valid');
  });

  it('determines monthly backup reminder state', () => {
    const sample: WeightEntry[] = Array.from({ length: 5 }, (_, i) => ({
      id: i + 1,
      recordedAt: '2026-12-10T08:00:00.000Z',
      weightKg: 72.4,
      bodyFatPct: null,
      source: 'manual',
      note: '',
      createdAt: '2026-12-10T08:00:00.000Z',
    }));

    expect(isMonthlyBackupDue([], null)).toBe(false);
    expect(isMonthlyBackupDue(sample, null)).toBe(true);
    expect(
      isMonthlyBackupDue(sample, '2026-12-01T00:00:00.000Z', new Date('2026-12-10T00:00:00.000Z'))
    ).toBe(false);
    expect(
      isMonthlyBackupDue(sample, '2026-10-01T00:00:00.000Z', new Date('2026-12-10T00:00:00.000Z'))
    ).toBe(true);
  });
});
