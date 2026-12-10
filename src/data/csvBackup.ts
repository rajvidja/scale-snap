import type { EntrySource, WeightEntry } from './db';
import { isValidBodyFatPct, isValidWeightKg, roundTo } from './metrics';

const CSV_HEADER = 'recordedAt,weightKg,bodyFatPct,source,note';

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

export function exportEntriesToCsv(entries: WeightEntry[]): string {
  const sorted = [...entries].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  );
  const rows = sorted.map((e) => {
    const recordedAt = escapeCsvCell(e.recordedAt);
    const weightKg = roundTo(e.weightKg, 2).toString();
    const bodyFatPct = e.bodyFatPct != null ? roundTo(e.bodyFatPct, 1).toString() : '';
    const source = e.source;
    const note = escapeCsvCell(e.note ?? '');
    return `${recordedAt},${weightKg},${bodyFatPct},${source},${note}`;
  });
  return [CSV_HEADER, ...rows].join('\n');
}

export interface CsvImportResult {
  entries: Array<Omit<WeightEntry, 'id' | 'createdAt'>>;
  skippedCount: number;
}

export function parseEntriesFromCsv(csvText: string): CsvImportResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { entries: [], skippedCount: 0 };
  }

  const firstCells = parseCsvLine(lines[0]).map((c) => c.trim().toLowerCase());
  const hasHeader =
    firstCells.includes('recordedat') || firstCells.includes('weightkg');
  const startIndex = hasHeader ? 1 : 0;

  const entries: Array<Omit<WeightEntry, 'id' | 'createdAt'>> = [];
  let skippedCount = 0;

  for (let i = startIndex; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const [rawDate, rawWeight, rawBodyFat = '', rawSource = 'manual', rawNote = ''] = cells;

    const dt = new Date(rawDate?.trim() ?? '');
    const weightKg = Number.parseFloat((rawWeight ?? '').trim());
    if (Number.isNaN(dt.getTime()) || !isValidWeightKg(weightKg)) {
      skippedCount++;
      continue;
    }

    let bodyFatPct: number | null = null;
    if (rawBodyFat.trim().length > 0) {
      const bf = Number.parseFloat(rawBodyFat.trim());
      if (!isValidBodyFatPct(bf)) {
        skippedCount++;
        continue;
      }
      bodyFatPct = roundTo(bf, 1);
    }

    const cleanSource: EntrySource =
      rawSource.trim().toLowerCase() === 'scan' ? 'scan' : 'manual';

    entries.push({
      recordedAt: dt.toISOString(),
      weightKg,
      bodyFatPct,
      source: cleanSource,
      note: rawNote.trim().slice(0, 140),
    });
  }

  return { entries, skippedCount };
}

/**
 * Returns true if the user has logged entries and hasn't backed up in 30+ days
 * (or has >= 5 entries without any backup yet).
 */
export function isMonthlyBackupDue(
  entries: WeightEntry[],
  lastBackupAt: string | null,
  now = new Date()
): boolean {
  if (entries.length === 0) return false;
  if (!lastBackupAt) {
    return entries.length >= 5;
  }
  const last = new Date(lastBackupAt).getTime();
  if (Number.isNaN(last)) return true;
  const daysSince = (now.getTime() - last) / (1000 * 60 * 60 * 24);
  return daysSince >= 30;
}
