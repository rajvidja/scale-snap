import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bell, ChevronLeft, Download, Trash2, Upload } from 'lucide-react';
import { exportEntriesToCsv, isMonthlyBackupDue, parseEntriesFromCsv } from '../../data/csvBackup';
import type { UserSettings, WeightEntry, WeightUnit } from '../../data/db';
import {
  addWeightEntry,
  clearAllEntries,
  updateSettings,
} from '../../data/entriesRepository';
import {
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
import { supportsInstalledWebAppNotifications } from './reminderSupport';

interface SettingsSheetProps {
  isOpen: boolean;
  settings: UserSettings;
  entries: WeightEntry[];
  onClose: () => void;
}

export function SettingsSheet({ isOpen, settings, entries, onClose }: SettingsSheetProps) {
  const titleId = useId();
  const goalWeightId = useId();
  const goalFatId = useId();
  const reminderTimeId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [unit, setUnit] = useState<WeightUnit>(settings.unit);
  const [goalWeightInput, setGoalWeightInput] = useState('');
  const [goalFatInput, setGoalFatInput] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(settings.reminderEnabled);
  const [reminderTime, setReminderTime] = useState(settings.reminderTime || '08:00');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const notificationsSupported = supportsInstalledWebAppNotifications();
  const backupDue = isMonthlyBackupDue(entries, settings.lastBackupAt);

  useEffect(() => {
    if (!isOpen) return;
    setUnit(settings.unit);
    setGoalWeightInput(
      settings.goalWeightKg != null
        ? displayWeight(settings.goalWeightKg, settings.unit, 1).toFixed(1)
        : ''
    );
    setGoalFatInput(settings.goalBodyFatPct != null ? settings.goalBodyFatPct.toFixed(1) : '');
    setReminderEnabled(settings.reminderEnabled);
    setReminderTime(settings.reminderTime || '08:00');
    setStatusMessage(null);
    setConfirmDeleteOpen(false);
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleUnitChange = (nextUnit: WeightUnit) => {
    if (nextUnit === unit) return;
    hapticTap();
    if (goalWeightInput.trim()) {
      const currentVal = Number.parseFloat(goalWeightInput.replace(',', '.'));
      if (Number.isFinite(currentVal)) {
        const kg = toCanonicalKg(currentVal, unit);
        setGoalWeightInput(displayWeight(kg, nextUnit, 1).toFixed(1));
      }
    }
    setUnit(nextUnit);
  };

  const handleToggleReminder = async () => {
    hapticTap();
    if (reminderEnabled) {
      setReminderEnabled(false);
      return;
    }

    if (!notificationsSupported) return;

    if (Notification.permission === 'granted') {
      setReminderEnabled(true);
      setStatusMessage(null);
      return;
    }

    if (Notification.permission === 'denied') {
      setStatusMessage(
        'Notifications are blocked in your browser settings. Enable them to use daily reminders.'
      );
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setReminderEnabled(true);
      setStatusMessage(null);
    } else {
      setStatusMessage('Notification permission was not granted.');
    }
  };

  const handleExportCsv = async () => {
    hapticTap();
    const csv = exportEntriesToCsv(entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scale-snap-backup-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    await updateSettings({ lastBackupAt: new Date().toISOString() });
    hapticSuccess();
    setStatusMessage(`Exported ${entries.length} ${entries.length === 1 ? 'reading' : 'readings'} to CSV.`);
  };

  const handleImportCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const { entries: parsed, skippedCount } = parseEntriesFromCsv(text);
      if (parsed.length === 0) {
        hapticWarning();
        setStatusMessage('No valid Scale Snap rows found in that CSV file.');
        return;
      }

      for (const item of parsed) {
        await addWeightEntry(item);
      }

      hapticSuccess();
      setStatusMessage(
        `Imported ${parsed.length} ${parsed.length === 1 ? 'reading' : 'readings'}${
          skippedCount > 0 ? ` (${skippedCount} skipped)` : ''
        }.`
      );
    } catch {
      hapticWarning();
      setStatusMessage('Could not read that CSV file.');
    }
  };

  const handleDeleteAllConfirm = async () => {
    hapticWarning();
    await clearAllEntries();
    setConfirmDeleteOpen(false);
    setStatusMessage('All readings deleted from this device.');
  };

  const bounds = getWeightBounds(unit);
  const hasGoalWeight = goalWeightInput.trim().length > 0;
  const parsedGoalWeightKg = hasGoalWeight
    ? toCanonicalKg(Number.parseFloat(goalWeightInput.replace(',', '.')), unit)
    : null;
  const goalWeightValid =
    !hasGoalWeight || (parsedGoalWeightKg != null && isValidWeightKg(parsedGoalWeightKg));

  const hasGoalFat = goalFatInput.trim().length > 0;
  const parsedGoalFat = hasGoalFat ? Number.parseFloat(goalFatInput.replace(',', '.')) : null;
  const goalFatValid = !hasGoalFat || (parsedGoalFat != null && isValidBodyFatPct(parsedGoalFat));

  const canSave = goalWeightValid && goalFatValid;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    await updateSettings({
      unit,
      goalWeightKg: parsedGoalWeightKg,
      goalBodyFatPct: parsedGoalFat,
      reminderEnabled: notificationsSupported ? reminderEnabled : false,
      reminderTime,
    });
    hapticSuccess();
    onClose();
  };

  return (
    <SheetModal isOpen={isOpen} labelledBy={titleId} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="sheet-header">
          <button
            type="button"
            className="btn btn--icon"
            aria-label="Back"
            onClick={() => {
              hapticTap();
              onClose();
            }}
          >
            <ChevronLeft size={22} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <h2 id={titleId} className="t-headline">
            Settings
          </h2>
          <button
            type="submit"
            className="btn btn--prominent"
            style={{ minHeight: '44px', padding: '0 16px' }}
            disabled={!canSave}
          >
            Done
          </button>
        </div>

        {/* Units */}
        <div className="field-group">
          <span className="field-label">Units</span>
          <div
            role="group"
            aria-label="Weight unit"
            className="pill-track"
            style={{ gridTemplateColumns: '1fr 1fr' }}
          >
            {(['kg', 'lb'] as const).map((u) => (
              <button
                key={u}
                type="button"
                className="pill-option"
                style={{ minHeight: '44px' }}
                aria-pressed={unit === u}
                onClick={() => handleUnitChange(u)}
              >
                {u === 'kg' ? 'Kilograms (kg)' : 'Pounds (lb)'}
              </button>
            ))}
          </div>
        </div>

        {/* Goals */}
        <div className="field-group">
          <label htmlFor={goalWeightId} className="field-label">
            Goal Weight ({unit})
          </label>
          <div className="field-input-wrap">
            <input
              id={goalWeightId}
              type="text"
              inputMode="decimal"
              className={`field field--with-suffix${!goalWeightValid ? ' field--error' : ''}`}
              placeholder={unit === 'kg' ? 'e.g. 70.0' : 'e.g. 154.0'}
              value={goalWeightInput}
              onChange={(e) => setGoalWeightInput(e.target.value)}
            />
            <span className="field-suffix">{unit}</span>
          </div>
          {!goalWeightValid && (
            <p className="field-error-text" role="alert">
              Enter a goal weight between {bounds.min} and {bounds.max} {unit}.
            </p>
          )}
        </div>

        <div className="field-group">
          <label htmlFor={goalFatId} className="field-label">
            Goal Body Fat %
          </label>
          <div className="field-input-wrap">
            <input
              id={goalFatId}
              type="text"
              inputMode="decimal"
              className={`field field--with-suffix${!goalFatValid ? ' field--error' : ''}`}
              placeholder="e.g. 15.0"
              value={goalFatInput}
              onChange={(e) => setGoalFatInput(e.target.value)}
            />
            <span className="field-suffix">%</span>
          </div>
          {!goalFatValid && (
            <p className="field-error-text" role="alert">
              Enter a goal between {MIN_BODY_FAT_PCT}% and {MAX_BODY_FAT_PCT}%.
            </p>
          )}
        </div>

        {/* Conditional Daily Reminder (only shown when supported for installed web apps) */}
        {notificationsSupported && (
          <div className="card" style={{ marginTop: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Bell size={18} strokeWidth={2} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                <div>
                  <div className="t-subhead" style={{ fontWeight: 700 }}>
                    Daily Reminder
                  </div>
                  <div className="t-caption-1 t-secondary">
                    Remind me to weigh in
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminderEnabled}
                aria-label="Enable daily reminder"
                className="switch"
                onClick={() => void handleToggleReminder()}
              />
            </div>

            {reminderEnabled && (
              <div style={{ marginTop: '12px' }}>
                <label htmlFor={reminderTimeId} className="t-footnote t-secondary" style={{ display: 'block', marginBottom: '6px' }}>
                  Reminder Time
                </label>
                <input
                  id={reminderTimeId}
                  type="time"
                  className="field"
                  style={{ background: 'var(--bg)' }}
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        {/* CSV Backup & Restore */}
        <div className="card" style={{ marginTop: '20px' }}>
          <div className="t-headline" style={{ marginBottom: '4px' }}>
            Backup & Restore (CSV)
          </div>
          <p className="t-footnote t-secondary" style={{ margin: '0 0 12px' }}>
            {backupDue
              ? 'Monthly backup recommended: data lives only in this browser.'
              : settings.lastBackupAt
                ? `Last backed up ${new Date(settings.lastBackupAt).toLocaleDateString()}.`
                : 'Export a CSV copy monthly to keep a backup of your history.'}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <button
              type="button"
              className="btn btn--tinted"
              style={{ background: 'var(--bg)' }}
              disabled={entries.length === 0}
              onClick={() => void handleExportCsv()}
            >
              <Download size={16} strokeWidth={2} aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className="btn btn--tinted"
              style={{ background: 'var(--bg)' }}
              onClick={() => {
                hapticTap();
                fileInputRef.current?.click();
              }}
            >
              <Upload size={16} strokeWidth={2} aria-hidden="true" />
              <span>Import CSV</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportCsv(e)}
          />
        </div>

        {statusMessage && (
          <p role="status" className="t-footnote" style={{ color: 'var(--accent-text)', fontWeight: 600, marginTop: '12px', marginBottom: 0 }}>
            {statusMessage}
          </p>
        )}

        {/* Delete All Data */}
        <div style={{ marginTop: '20px' }}>
          {!confirmDeleteOpen ? (
            <button
              type="button"
              className="btn btn--tinted btn--block"
              style={{ color: 'var(--bad-text)' }}
              disabled={entries.length === 0}
              onClick={() => {
                hapticWarning();
                setConfirmDeleteOpen(true);
              }}
            >
              <Trash2 size={17} strokeWidth={2} aria-hidden="true" />
              <span>Delete All Data</span>
            </button>
          ) : (
            <div className="card" role="alertdialog" aria-labelledby="delete-all-title">
              <div id="delete-all-title" className="t-headline" style={{ marginBottom: '4px' }}>
                Delete all {entries.length} readings?
              </div>
              <p className="t-footnote t-secondary" style={{ margin: '0 0 12px' }}>
                This permanently removes all weigh-ins from this device. Export a CSV backup first if
                you want to keep a copy.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn--tinted"
                  style={{ background: 'var(--bg)' }}
                  onClick={() => {
                    hapticTap();
                    setConfirmDeleteOpen(false);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn--destructive"
                  onClick={() => void handleDeleteAllConfirm()}
                >
                  Delete All
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </SheetModal>
  );
}
