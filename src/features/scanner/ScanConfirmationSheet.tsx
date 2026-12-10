import { useEffect, useId, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2 } from 'lucide-react';
import type { WeightUnit } from '../../data/db';
import { addWeightEntry } from '../../data/entriesRepository';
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

interface ScanConfirmationSheetProps {
  isOpen: boolean;
  unit: WeightUnit;
  detectedWeightKg: number | null;
  detectedBodyFatPct: number | null;
  photoDeleted: boolean;
  onScanBodyFat: (currentWeightKg: number | null) => void;
  onClose: () => void;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function ScanConfirmationSheet({
  isOpen,
  unit,
  detectedWeightKg,
  detectedBodyFatPct,
  photoDeleted,
  onScanBodyFat,
  onClose,
}: ScanConfirmationSheetProps) {
  const titleId = useId();
  const weightId = useId();
  const fatId = useId();
  const dateId = useId();
  const noteId = useId();

  const [weightInput, setWeightInput] = useState('');
  const [bodyFatInput, setBodyFatInput] = useState('');
  const [dateTimeInput, setDateTimeInput] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setWeightInput(
      detectedWeightKg != null ? displayWeight(detectedWeightKg, unit, 1).toFixed(1) : ''
    );
    setBodyFatInput(detectedBodyFatPct != null ? detectedBodyFatPct.toFixed(1) : '');
    setDateTimeInput(toLocalDateTimeInputValue(new Date()));
    setNoteInput('');
    setSubmitting(false);
  }, [isOpen, detectedWeightKg, detectedBodyFatPct, unit]);

  if (!isOpen) return null;

  const bounds = getWeightBounds(unit);
  const parsedWeight = Number.parseFloat(weightInput.replace(',', '.'));
  const canonicalWeightKg = weightInput.trim() ? toCanonicalKg(parsedWeight, unit) : NaN;
  const weightValid = weightInput.trim().length > 0 && isValidWeightKg(canonicalWeightKg);

  const hasFat = bodyFatInput.trim().length > 0;
  const parsedFat = Number.parseFloat(bodyFatInput.replace(',', '.'));
  const fatValid = !hasFat || isValidBodyFatPct(parsedFat);

  const parsedDate = new Date(dateTimeInput);
  const canSave = weightValid && fatValid && !Number.isNaN(parsedDate.getTime()) && !submitting;

  const previewFatKg =
    weightValid && hasFat && fatValid ? calculateFatMassKg(canonicalWeightKg, parsedFat) : null;
  const previewLeanKg =
    weightValid && hasFat && fatValid ? calculateLeanMassKg(canonicalWeightKg, parsedFat) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) {
      hapticWarning();
      return;
    }

    setSubmitting(true);
    try {
      await addWeightEntry({
        weightKg: canonicalWeightKg,
        bodyFatPct: hasFat ? parsedFat : null,
        recordedAt: parsedDate.toISOString(),
        source: 'scan',
        note: noteInput.trim(),
      });
      hapticSuccess();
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
            Confirm Scan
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

        {photoDeleted && (
          <div
            role="status"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '999px',
              background: 'var(--good-bg)',
              color: 'var(--good-text)',
              fontSize: 'var(--text-footnote)',
              fontWeight: 600,
              marginBottom: '16px',
            }}
          >
            <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>Photo deleted ✓</span>
          </div>
        )}

        <div className="field-group">
          <label htmlFor={weightId} className="field-label">
            Detected Weight ({unit})
          </label>
          <div className="field-input-wrap">
            <input
              id={weightId}
              type="text"
              inputMode="decimal"
              className={`field field--with-suffix${
                weightInput.trim() && !weightValid ? ' field--error' : ''
              }`}
              style={{
                fontSize: '1.875rem',
                fontWeight: 700,
                minHeight: '64px',
                fontVariantNumeric: 'tabular-nums',
              }}
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
            />
            <span className="field-suffix">{unit}</span>
          </div>
          {weightInput.trim() && !weightValid && (
            <p className="field-error-text" role="alert">
              Enter a weight between {bounds.min} and {bounds.max} {unit}.
            </p>
          )}
        </div>

        <div className="field-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label htmlFor={fatId} className="field-label">
              Body Fat %
            </label>
            <button
              type="button"
              className="btn btn--plain"
              style={{ minHeight: '44px', fontSize: 'var(--text-footnote)' }}
              onClick={() => {
                hapticTap();
                onScanBodyFat(weightValid ? canonicalWeightKg : detectedWeightKg);
              }}
            >
              <Camera size={15} strokeWidth={2} aria-hidden="true" />
              <span>{hasFat ? 'Rescan Body Fat %' : 'Scan Body Fat %'}</span>
            </button>
          </div>
          <div className="field-input-wrap">
            <input
              id={fatId}
              type="text"
              inputMode="decimal"
              className={`field field--with-suffix${!fatValid ? ' field--error' : ''}`}
              style={{
                fontSize: '1.5rem',
                fontWeight: 700,
                minHeight: '58px',
                fontVariantNumeric: 'tabular-nums',
              }}
              placeholder="Optional"
              value={bodyFatInput}
              onChange={(e) => setBodyFatInput(e.target.value)}
            />
            <span className="field-suffix">%</span>
          </div>
          {!fatValid && (
            <p className="field-error-text" role="alert">
              Enter a body fat percentage between {MIN_BODY_FAT_PCT}% and {MAX_BODY_FAT_PCT}%.
            </p>
          )}
        </div>

        {previewFatKg != null && previewLeanKg != null && (
          <div className="metrics-grid" style={{ marginTop: '16px' }}>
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
          <label htmlFor={dateId} className="field-label">
            Date & Time
          </label>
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
            placeholder="Morning, fasted..."
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
          />
        </div>
      </form>
    </SheetModal>
  );
}
