import { describe, expect, it } from 'vitest';
import { extractDecimalCandidates, parseScaleReading } from './ocrParser';

describe('extractDecimalCandidates', () => {
  it('extracts clean decimal numbers and normalizes spacing/commas', () => {
    expect(extractDecimalCandidates('72.4')).toEqual(['72.4']);
    expect(extractDecimalCandidates(' 72 . 4 \n')).toEqual(['72.4']);
    expect(extractDecimalCandidates('72,4')).toEqual(['72.4']);
    expect(extractDecimalCandidates('18..2')).toEqual(['18.2']);
  });

  it('ignores numbers without a decimal point', () => {
    expect(extractDecimalCandidates('72')).toEqual([]);
    expect(extractDecimalCandidates('888')).toEqual([]);
  });
});

describe('parseScaleReading — weight', () => {
  it('accepts valid kg readings between 20 and 300 kg', () => {
    const res = parseScaleReading('72.4\n', 'weight', 'kg');
    expect(res).not.toBeNull();
    expect(res?.value).toBe(72.4);
    expect(res?.canonicalKg).toBeCloseTo(72.4, 3);

    expect(parseScaleReading('20.0', 'weight', 'kg')?.value).toBe(20.0);
    expect(parseScaleReading('300.0', 'weight', 'kg')?.value).toBe(300.0);
  });

  it('rejects weight readings outside 20–300 kg', () => {
    expect(parseScaleReading('19.9', 'weight', 'kg')).toBeNull();
    expect(parseScaleReading('300.1', 'weight', 'kg')).toBeNull();
    expect(parseScaleReading('0.0', 'weight', 'kg')).toBeNull();
  });

  it('validates lb readings against the converted 20–300 kg bounds', () => {
    const validLb = parseScaleReading('159.6', 'weight', 'lb');
    expect(validLb).not.toBeNull();
    expect(validLb?.value).toBe(159.6);
    expect(validLb?.canonicalKg).toBeCloseTo(72.393, 2);

    // 40 lb is ~18.1 kg -> below 20 kg minimum
    expect(parseScaleReading('40.0', 'weight', 'lb')).toBeNull();
  });

  it('skips out-of-range noise and picks the valid reading', () => {
    const res = parseScaleReading('0.5  74.2', 'weight', 'kg');
    expect(res?.value).toBe(74.2);
  });
});

describe('parseScaleReading — bodyFat', () => {
  it('accepts body fat % between 3 and 60%', () => {
    expect(parseScaleReading('18.5', 'bodyFat')?.value).toBe(18.5);
    expect(parseScaleReading('3.0', 'bodyFat')?.value).toBe(3.0);
    expect(parseScaleReading('60.0', 'bodyFat')?.value).toBe(60.0);
  });

  it('rejects body fat % outside 3–60%', () => {
    expect(parseScaleReading('2.9', 'bodyFat')).toBeNull();
    expect(parseScaleReading('60.1', 'bodyFat')).toBeNull();
    expect(parseScaleReading('72.4', 'bodyFat')).toBeNull();
  });
});
