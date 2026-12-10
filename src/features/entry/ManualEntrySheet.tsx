import { useEffect, useId, useState, type FormEvent } from 'react';
import { addWeightEntry } from '../../data/entriesRepository';
import type { WeightUnit } from '../../data/db';
import {
  calculateFatMassKg,
  calculateLeanMassKg,
  displayWeight,
  getWeightBounds,
  isValidBodyFatPct,
  isValidWeightKg,
  MAX_BODY_FAT_PCT,
  MIN_BODY_FAT_PCT,
  toCanonicalKg,
} from '../../data/metrics';
import { SheetModal } from '../../ui/components/SheetModal';
import { hapticSuccess, hapticTap, hapticWarning } from '../../ui/utils/haptics';

interface ManualEntrySheetProps {
  isOpen: boolean;
  unit: WeightUnit;
  initialWeightKg?: number | null;
  initialBodyFatPct?: number | null;
  source?: 'manual' | 'scan';
  onClose: () => void;
  onSaved?: () => void;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function yesterdayMorningInputValue(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(8, 0, 0, 0);
  return toLocalDateTimeInputValue(d);
}

export function ManualEntrySheet({
  isOpen,
  unit,
  initialWeightKg = null,
  initialBodyFatPct = null,
  source = 'manual',
  onClose,
  onSaved,
}: ManualEntrySheetProps) {
  const titleId = useId();
  const weightId = useId();
  const bodyFatId = useId();
  const dateId = useId();
  const noteId = useId();

  const [weightInput, setWeightInput] = useState('');
  const [bodyFatInput, setBodyFatInput] = useState('');
  const [dateTimeInput, setDateTimeInput] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [touchedWeight, setTouchedWeight] = useState(false);
  const [touchedBodyFat, setTouchedBodyFat] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setWeightInput(
      initialWeightKg != null ? displayWeight(initialWeightKg, unit, 1).toFixed(1) : ''
    );
    setBodyFatInput(initialBodyFatPct != null ? initialBodyFatPct.toFixed(1) : '');
    setDateTimeInput(toLocalDateTimeInputValue(new Date()));
    setNoteInput('');
    setTouchedWeight(false);
    setTouchedBodyFat(false);
    setSubmitting(false);
  }, [isOpen, initialWeightKg, initialBodyFatPct, unit]);

  if (!isOpen) return null;

  const bounds = getWeightBounds(unit);
  const parsedWeight = Number.parseFloat(weightInput.replace(',', '.'));
  const hasWeightText = weightInput.trim().length > 0;
  const canonicalWeightKg = hasWeightText ? toCanonicalKg(parsedWeight, unit) : NaN;
  const weightValid = hasWeightText && isValidWeightKg(canonicalWeightKg);

  const hasBodyFatText = bodyFatInput.trim().length > 0;
  const parsedBodyFat = Number.parseFloat(bodyFatInput.replace(',', '.'));
  const bodyFatValid = !hasBodyFatText || isValidBodyFatPct(parsedBodyFat);

  const parsedDate = new Date(dateTimeInput);
  const dateValid = !Number.isNaN(parsedDate.getTime());

  const canSave = weightValid && bodyFatValid && dateValid && !submitting;

  const showWeightError = touchedWeight && !weightValid;
  const showBodyFatError = touchedBodyFat && hasBodyFatText && !bodyFatValid;

  const previewFatKg =
    weightValid && hasBodyFatText && bodyFatValid
      ? calculateFatMassKg(canonicalWeightKg, parsedBodyFat)
      : null;
  const previewLeanKg =
    weightValid && hasBodyFatText && bodyFatValid
      ? calculateLeanMassKg(canonicalWeightKg, parsedBodyFat)
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouchedWeight(true);
    setTouchedBodyFat(true);
    if (!canSave) {
      hapticWarning();
      return;
    }

    setSubmitting(true);
    try {
      await addWeightEntry({
        weightKg: canonicalWeightKg,
        bodyFatPct: hasBodyFatText ? parsedBodyFat : null,
        recordedAt: parsedDate.toISOString(),
        source,
        note: noteInput.trim(),
      });
      hapticSuccess();
      onSaved?.();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SheetModal isOpen={isOpen} labelledBy={titleId} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
          <div className="sheet-header">
            <button
              type="button"
              className="btn btn--plain"
              onClick={() => {
                hapticTap();
                onClose();
              }}
            >
              Cancel
            </button>
            <h2 id={titleId} className="t-headline">
              {source === 'scan' ? 'Confirm Reading' : 'Log Reading'}
            </h2>
            <button
              type="submit"
              className="btn btn--prominent"
              style={{ minHeight: '44px', padding: '0 16px' }}
              disabled={!canSave}
            >
              Save
            </button>
          </div>

          <div className="field-group">
            <label htmlFor={weightId} className="field-label">
              Weight ({unit})
            </label>
            <div className="field-input-wrap">
              <input
                id={weightId}
                type="text"
                inputMode="decimal"
                autoFocus
                className={`field field--with-suffix${showWeightError ? ' field--error' : ''}`}
                placeholder={unit === 'kg' ? '72.4' : '159.6'}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                onBlur={() => setTouchedWeight(true)}
                aria-invalid={showWeightError}
              />
              <span className="field-suffix">{unit}</span>
            </div>
            {showWeightError ? (
              <p className="field-error-text" role="alert">
                Enter a weight between {bounds.min} and {bounds.max} {unit}.
              </p>
            ) : (
              <p className="field-hint">
                Accepted range: {bounds.min}–{bounds.max} {unit}
              </p>
            )}
          </div>

          <div className="field-group">
            <label htmlFor={bodyFatId} className="field-label">
              Body Fat % <span className="t-secondary" style={{ fontWeight: 400 }}>(Optional)</span>
            </label>
            <div className="field-input-wrap">
              <input
                id={bodyFatId}
                type="text"
                inputMode="decimal"
                className={`field field--with-suffix${showBodyFatError ? ' field--error' : ''}`}
                placeholder="18.2"
                value={bodyFatInput}
                onChange={(e) => setBodyFatInput(e.target.value)}
                onBlur={() => setTouchedBodyFat(true)}
                aria-invalid={showBodyFatError}
              />
              <span className="field-suffix">%</span>
            </div>
            {showBodyFatError ? (
              <p className="field-error-text" role="alert">
                Enter a body fat percentage between {MIN_BODY_FAT_PCT}% and {MAX_BODY_FAT_PCT}%.
              </p>
            ) : null}
          </div>

          {previewFatKg != null && previewLeanKg != null && (
            <div className="metrics-grid" style={{ marginTop: '16px' }} aria-live="polite">
              <div className="metric-tile" style={{ background: 'var(--bg-cell)' }}>
                <div className="metric-tile-label">Fat Mass</div>
                <div className="metric-tile-value">
                  {displayWeight(previewFatKg, unit, 1).toFixed(1)} {unit}
                </div>
              </div>
              <div className="metric-tile" style={{ background: 'var(--bg-cell)' }}>
                <div className="metric-tile-label">Lean Mass</div>
                <div className="metric-tile-value">
                  {displayWeight(previewLeanKg, unit, 1).toFixed(1)} {unit}
                </div>
              </div>
            </div>
          )}

          <div className="field-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label htmlFor={dateId} className="field-label">
                Date & Time
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn btn--tinted"
                  style={{ minHeight: '44px', padding: '0 14px', fontSize: 'var(--text-caption-1)', borderRadius: '999px' }}
                  onClick={() => {
                    hapticTap();
                    setDateTimeInput(toLocalDateTimeInputValue(new Date()));
                  }}
                >
                  Now
                </button>
                <button
                  type="button"
                  className="btn btn--tinted"
                  style={{ minHeight: '44px', padding: '0 14px', fontSize: 'var(--text-caption-1)', borderRadius: '999px' }}
                  onClick={() => {
                    hapticTap();
                    setDateTimeInput(yesterdayMorningInputValue());
                  }}
                >
                  Yesterday AM
                </button>
              </div>
            </div>
            <input
              id={dateId}
              type="datetime-local"
              className="field"
              value={dateTimeInput}
              onChange={(e) => setDateTimeInput(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label htmlFor={noteId} className="field-label">
              Note <span className="t-secondary" style={{ fontWeight: 400 }}>(Optional)</span>
            </label>
            <input
              id={noteId}
              type="text"
              maxLength={140}
              className="field"
              placeholder="Morning, fasted, post-workout..."
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
            />
          </div>
        </form>
    </SheetModal>
  );
}
