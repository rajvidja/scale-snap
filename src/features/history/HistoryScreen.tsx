import { useMemo, useRef, useState } from 'react';
import { CalendarDays, Camera, PenLine, RotateCcw, Trash2, X } from 'lucide-react';
import type { UserSettings, WeightEntry } from '../../data/db';
import { deleteWeightEntry, restoreWeightEntry } from '../../data/entriesRepository';
import {
  computeWeeklySummaries,
  displayWeight,
  formatWeekHeaderLabel,
  kgToLb,
  sortEntriesDesc,
} from '../../data/metrics';
import { DirectionalBadge } from '../../ui/components/DirectionalBadge';
import { hapticTap, hapticWarning } from '../../ui/utils/haptics';

interface HistoryScreenProps {
  entries: WeightEntry[];
  settings: UserSettings;
  onOpenManualEntry: () => void;
}

interface HistoryCardProps {
  entry: WeightEntry;
  deltaFromPrevKg: number | null;
  unit: UserSettings['unit'];
  onDelete: (entry: WeightEntry) => void;
}

function HistoryEntryCard({ entry, deltaFromPrevKg, unit, onDelete }: HistoryCardProps) {
  const [offsetX, setOffsetX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const swipingRef = useRef(false);

  const dt = new Date(entry.recordedAt);
  const dateStr = dt.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeStr = dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const weightVal = displayWeight(entry.weightKg, unit, 1).toFixed(1);
  const deltaInUnit =
    deltaFromPrevKg == null ? null : unit === 'lb' ? kgToLb(deltaFromPrevKg) : deltaFromPrevKg;

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    swipingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startXRef.current == null || startYRef.current == null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = e.touches[0].clientY - startYRef.current;
    if (!swipingRef.current && Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) {
      swipingRef.current = true;
      setOffsetX(Math.max(-108, dx));
    }
  };

  const handleTouchEnd = () => {
    if (offsetX < -84) {
      setOffsetX(0);
      onDelete(entry);
    } else if (offsetX < -42) {
      setOffsetX(-80);
    } else {
      setOffsetX(0);
    }
    startXRef.current = null;
    startYRef.current = null;
  };

  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 'var(--radius-lg)',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--red)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingRight: '22px',
          fontWeight: 700,
          fontSize: 'var(--text-footnote)',
          borderRadius: 'var(--radius-lg)',
        }}
      >
        Delete
      </div>

      <article
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="card"
        style={{
          position: 'relative',
          transform: `translateX(${offsetX}px)`,
          transition: startXRef.current == null ? 'transform 0.2s ease-out' : 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="t-caption-1 t-secondary" style={{ marginBottom: '6px' }}>
            {dateStr} · {timeStr}
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' }}>
            <span className="t-numeric" style={{ fontSize: '1.75rem', fontWeight: 800, lineHeight: 1.1 }}>
              {weightVal}
            </span>
            <span className="t-subhead t-secondary">{unit}</span>
            {entry.bodyFatPct != null && (
              <span className="t-subhead t-secondary t-numeric">
                · {entry.bodyFatPct.toFixed(1)}% fat
              </span>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginTop: '8px',
            }}
          >
            {deltaInUnit != null && (
              <DirectionalBadge
                variant="inline"
                delta={deltaInUnit}
                unitLabel={unit}
                contextLabel="vs prev"
              />
            )}
            <span
              className="t-caption-1 t-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              {entry.source === 'scan' ? (
                <Camera size={13} strokeWidth={2} aria-hidden="true" />
              ) : (
                <PenLine size={13} strokeWidth={2} aria-hidden="true" />
              )}
              <span>{entry.source === 'scan' ? 'Scanned' : 'Manual'}</span>
              {entry.note ? ` · ${entry.note}` : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn--icon"
          style={{
            background: offsetX <= -70 ? 'var(--red)' : 'var(--bg)',
            color: offsetX <= -70 ? '#ffffff' : 'var(--bad-text)',
            flexShrink: 0,
          }}
          aria-label={`Delete ${weightVal} ${unit} reading from ${dateStr}`}
          onClick={() => onDelete(entry)}
        >
          <Trash2 size={17} strokeWidth={2} aria-hidden="true" />
        </button>
      </article>
    </div>
  );
}

export function HistoryScreen({ entries, settings, onOpenManualEntry }: HistoryScreenProps) {
  const { unit } = settings;
  const [deletedEntry, setDeletedEntry] = useState<WeightEntry | null>(null);
  const weeks = useMemo(() => computeWeeklySummaries(entries), [entries]);

  // Precompute entry-to-previous delta map
  const prevDeltaMap = useMemo(() => {
    const desc = sortEntriesDesc(entries);
    const map = new Map<number, number | null>();
    for (let i = 0; i < desc.length; i++) {
      const curr = desc[i];
      const prev = desc[i + 1];
      if (curr.id != null) {
        map.set(curr.id, prev ? curr.weightKg - prev.weightKg : null);
      }
    }
    return map;
  }, [entries]);

  const handleDelete = async (entry: WeightEntry) => {
    if (entry.id == null) return;
    hapticWarning();
    await deleteWeightEntry(entry.id);
    setDeletedEntry(entry);
  };

  const handleUndo = async () => {
    if (!deletedEntry) return;
    hapticTap();
    await restoreWeightEntry(deletedEntry);
    setDeletedEntry(null);
  };

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="t-screen-title">History</h1>
      </header>

      {weeks.length === 0 ? (
        <section className="card">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
            <div className="hero-badge" aria-hidden="true">
              <CalendarDays size={22} strokeWidth={2.2} />
            </div>
            <h2 className="t-title-2">No readings yet</h2>
            <p className="t-subhead t-secondary" style={{ margin: 0 }}>
              Your logged weigh-ins will appear here grouped by week with weekly averages.
            </p>
            <button
              type="button"
              className="btn btn--prominent"
              onClick={() => {
                hapticTap();
                onOpenManualEntry();
              }}
            >
              Log Reading
            </button>
          </div>
        </section>
      ) : (
        <div className="stack" style={{ gap: '24px' }}>
          {weeks.map((week) => (
            <section
              key={week.weekKey}
              aria-label={`Week of ${formatWeekHeaderLabel(week.weekStart)}`}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  gap: '8px',
                  padding: '0 4px 10px',
                  flexWrap: 'wrap',
                }}
              >
                <h2 className="t-footnote t-secondary" style={{ margin: 0, fontWeight: 700 }}>
                  {formatWeekHeaderLabel(week.weekStart)}
                </h2>
                <span className="t-footnote t-secondary t-numeric">
                  Avg {displayWeight(week.avgWeightKg, unit, 1).toFixed(1)} {unit}
                  {week.avgBodyFatPct != null ? ` · ${week.avgBodyFatPct.toFixed(1)}%` : ''}
                </span>
              </div>

              <div className="stack" style={{ gap: '10px' }}>
                {week.entries.map((entry, idx) => (
                  <HistoryEntryCard
                    key={entry.id ?? idx}
                    entry={entry}
                    deltaFromPrevKg={entry.id != null ? (prevDeltaMap.get(entry.id) ?? null) : null}
                    unit={unit}
                    onDelete={(item) => void handleDelete(item)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {deletedEntry && (
        <div role="status" aria-live="polite" className="undo-banner">
          <span className="t-subhead" style={{ fontWeight: 600 }}>
            Reading deleted
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              className="btn btn--plain"
              style={{ color: '#F07A2A' }}
              onClick={() => void handleUndo()}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="btn btn--icon"
              style={{ width: '44px', height: '44px', background: 'rgba(255,255,255,0.14)', color: '#fff' }}
              aria-label="Dismiss undo notification"
              onClick={() => setDeletedEntry(null)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
