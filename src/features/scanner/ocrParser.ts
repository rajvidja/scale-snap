import type { WeightUnit } from '../../data/db';
import {
  isValidBodyFatPct,
  isValidWeightKg,
  roundTo,
  toCanonicalKg,
} from '../../data/metrics';

export type ScanReadingType = 'weight' | 'bodyFat';

export interface ParsedScaleReading {
  type: ScanReadingType;
  value: number;
  canonicalKg: number | null;
  rawMatch: string;
}

/**
 * Normalizes OCR noise around decimal digits and extracts decimal candidates.
 */
export function extractDecimalCandidates(rawText: string): string[] {
  if (!rawText) return [];

  // Normalize comma decimal separators and stray spaces around dots
  const normalized = rawText
    .replace(/,/g, '.')
    .replace(/\s*\.\s*/g, '.')
    .replace(/\.{2,}/g, '.');

  const matches = normalized.match(/(?<!\d)\d{1,3}\.\d{1,2}(?!\d)/g);
  return matches ?? [];
}

/**
 * Parses OCR text for either a body weight (valid canonical range 20–300 kg)
 * or body fat percentage (valid range 3–60%).
 * Only numbers containing a decimal point are accepted to avoid noise triggers.
 */
export function parseScaleReading(
  rawText: string,
  type: ScanReadingType,
  unit: WeightUnit = 'kg'
): ParsedScaleReading | null {
  const candidates = extractDecimalCandidates(rawText);
  if (candidates.length === 0) return null;

  for (const token of candidates) {
    const num = Number.parseFloat(token);
    if (!Number.isFinite(num)) continue;

    if (type === 'weight') {
      const canonicalKg = toCanonicalKg(num, unit);
      if (isValidWeightKg(canonicalKg)) {
        return {
          type,
          value: roundTo(num, 1),
          canonicalKg,
          rawMatch: token,
        };
      }
    } else {
      if (isValidBodyFatPct(num)) {
        return {
          type,
          value: roundTo(num, 1),
          canonicalKg: null,
          rawMatch: token,
        };
      }
    }
  }

  return null;
}
