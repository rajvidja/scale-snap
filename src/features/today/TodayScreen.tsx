import { ArrowRight, Download, PenLine, Scale, Settings } from 'lucide-react';
import type { UserSettings, WeightEntry } from '../../data/db';
import { isMonthlyBackupDue } from '../../data/csvBackup';
import {
  computeBodyFatGoalProgress,
  computeEntryComposition,
  computeLatestDelta,
  computeWeekComparison,
  computeWeightGoalProgress,
  displayWeight,
  kgToLb,
  roundTo,
} from '../../data/metrics';
import { DirectionalBadge } from '../../ui/components/DirectionalBadge';
import { GoalGaugeCard } from '../../ui/components/GoalGaugeCard';
import { InstallBanner } from '../../ui/components/InstallBanner';
import { hapticTap } from '../../ui/utils/haptics';

interface TodayScreenProps {
  entries: WeightEntry[];
  settings: UserSettings;
  onOpenScan: () => void;
  onOpenManualEntry: () => void;
  onOpenSettings: () => void;
}

function formatDateHeading(iso: string, isToday: boolean): string {
  const date = new Date(iso);
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (isToday) {
    return `Today · ${timeStr}`;
  }
  const dayStr = date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  return `${dayStr} · ${timeStr}`;
}

export function TodayScreen({
  entries,
  settings,
  onOpenScan,
  onOpenManualEntry,
  onOpenSettings,
}: TodayScreenProps) {
  const { unit } = settings;
  const latestInfo = computeLatestDelta(entries);
  const weekCmp = computeWeekComparison(entries);
  const goalProgress = computeWeightGoalProgress(entries, settings);
  const bodyFatGoalProgress = computeBodyFatGoalProgress(entries, settings);
  const backupDue = isMonthlyBackupDue(entries, settings.lastBackupAt);

  const convertDelta = (kgDelta: number | null): number | null => {
    if (kgDelta == null) return null;
    return unit === 'lb' ? kgToLb(kgDelta) : kgDelta;
  };

  const latest = latestInfo.latest;
  const latestComp = latest
    ? computeEntryComposition(latest)
    : { fatMassKg: null, leanMassKg: null };

  const weightRemaining = goalProgress
    ? roundTo(
        Math.abs(unit === 'lb' ? kgToLb(goalProgress.remainingKg) : goalProgress.remainingKg),
        1
      ).toFixed(1)
    : null;

  const statusSentence = goalProgress
    ? goalProgress.reached
      ? 'You reached your weight goal'
      : `You are ${weightRemaining} ${unit} from your goal`
    : latest
      ? formatDateHeading(latest.recordedAt, latestInfo.isToday)
      : 'Scan your first scale reading to begin';

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="t-screen-title">Weight</h1>
        <button
          type="button"
          className="btn btn--icon"
          aria-label="Open Settings"
          onClick={() => {
            hapticTap();
            onOpenSettings();
          }}
        >
          <Settings size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <div className="stack">
        <InstallBanner />

        {backupDue && (
          <section className="card" aria-label="Monthly backup reminder">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <h2 className="t-headline" style={{ marginBottom: '2px' }}>
                  Monthly backup due
                </h2>
                <p className="t-footnote t-secondary" style={{ margin: 0 }}>
                  All data stays in this browser. Export a CSV copy to keep it safe.
                </p>
              </div>
              <button
                type="button"
                className="btn btn--prominent"
                style={{ minHeight: '44px', padding: '0 14px', flexShrink: 0 }}
                onClick={() => {
                  hapticTap();
                  onOpenSettings();
                }}
              >
                <Download size={16} strokeWidth={2.2} aria-hidden="true" />
                <span>Backup</span>
              </button>
            </div>
          </section>
        )}

        {!latest ? (
          <>
            <section className="card" aria-label="No readings yet">
              <div className="hero-row" style={{ marginBottom: '12px' }}>
                <div className="hero-badge" aria-hidden="true">
                  <Scale size={24} strokeWidth={2.2} />
                </div>
                <div className="hero-number-line">
                  <span className="hero-value">—</span>
                  <span className="hero-unit">{unit}</span>
                </div>
              </div>
              <p className="t-subhead t-secondary" style={{ margin: 0 }}>
                Scan your first reading or enter it manually. Photos are processed in memory and
                deleted right away.
              </p>
            </section>

            <button
              type="button"
              className="scan-highlight-btn"
              onClick={() => {
                hapticTap();
                onOpenScan();
              }}
            >
              <div>
                <div className="t-title-3" style={{ color: 'var(--dark-card-text)', marginBottom: '4px' }}>
                  Scan Scale
                </div>
                <div className="t-footnote" style={{ color: 'var(--dark-card-sub)' }}>
                  Scan your first reading with camera OCR
                </div>
              </div>
              <span className="scan-arrow-circle" aria-hidden="true">
                <ArrowRight size={22} strokeWidth={2.5} />
              </span>
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                className="btn btn--tinted"
                onClick={() => {
                  hapticTap();
                  onOpenManualEntry();
                }}
              >
                <PenLine size={18} strokeWidth={2} aria-hidden="true" />
                <span>Enter Manually</span>
              </button>
              <button
                type="button"
                className="btn btn--tinted"
                onClick={() => {
                  hapticTap();
                  onOpenSettings();
                }}
              >
                <Settings size={18} strokeWidth={2} aria-hidden="true" />
                <span>Goals & Backup</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Hero Weight Card */}
            <section className="card" aria-label="Latest reading">
              <div className="hero-row" style={{ marginBottom: '10px' }}>
                <div className="hero-badge" aria-hidden="true">
                  <Scale size={24} strokeWidth={2.2} />
                </div>
                <div className="hero-number-line">
                  <span className="hero-value">
                    {displayWeight(latest.weightKg, unit, 1).toFixed(1)}
                  </span>
                  <span className="hero-unit">{unit}</span>
                </div>
              </div>

              <p className="t-subhead t-secondary" style={{ margin: '0 0 12px' }}>
                {statusSentence}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <DirectionalBadge
                  delta={convertDelta(latestInfo.weightDeltaKg)}
                  unitLabel={unit}
                  contextLabel="vs prev"
                />
                {latest.bodyFatPct != null && (
                  <span className="delta-pill delta-pill--neutral">
                    {latest.bodyFatPct.toFixed(1)}% body fat
                  </span>
                )}
                <DirectionalBadge
                  delta={latestInfo.bodyFatDeltaPct}
                  unitLabel="%"
                  contextLabel="fat"
                />
              </div>

              {latestComp.fatMassKg != null && latestComp.leanMassKg != null && (
                <div className="metrics-grid" style={{ marginTop: '16px' }}>
                  <div className="metric-tile">
                    <div className="metric-tile-label">Fat Mass</div>
                    <div className="metric-tile-value">
                      {displayWeight(latestComp.fatMassKg, unit, 1).toFixed(1)} {unit}
                    </div>
                  </div>
                  <div className="metric-tile">
                    <div className="metric-tile-label">Lean Mass</div>
                    <div className="metric-tile-value">
                      {displayWeight(latestComp.leanMassKg, unit, 1).toFixed(1)} {unit}
                    </div>
                  </div>
                </div>
              )}

              {latest.note && (
                <p className="t-footnote t-secondary" style={{ margin: '12px 0 0' }}>
                  {latest.note}
                </p>
              )}
            </section>

            {/* Dark Highlight Scan Scale CTA Card */}
            <button
              type="button"
              className="scan-highlight-btn"
              onClick={() => {
                hapticTap();
                onOpenScan();
              }}
            >
              <div>
                <div className="t-title-3" style={{ color: 'var(--dark-card-text)', marginBottom: '4px' }}>
                  Scan Scale
                </div>
                <div className="t-footnote" style={{ color: 'var(--dark-card-sub)' }}>
                  Auto-reads display · photo deleted immediately
                </div>
              </div>
              <span className="scan-arrow-circle" aria-hidden="true">
                <ArrowRight size={22} strokeWidth={2.5} />
              </span>
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                className="btn btn--tinted"
                onClick={() => {
                  hapticTap();
                  onOpenManualEntry();
                }}
              >
                <PenLine size={18} strokeWidth={2} aria-hidden="true" />
                <span>Enter Manually</span>
              </button>
              <button
                type="button"
                className="btn btn--tinted"
                onClick={() => {
                  hapticTap();
                  onOpenSettings();
                }}
              >
                <Settings size={18} strokeWidth={2} aria-hidden="true" />
                <span>Goals & Backup</span>
              </button>
            </div>

            {/* Semicircle Goal Gauge(s) */}
            {goalProgress && (
              <GoalGaugeCard
                title="Weight Goal"
                targetLabel={`Target ${displayWeight(goalProgress.goalWeightKg, unit, 1).toFixed(1)} ${unit}`}
                progress={goalProgress.progress}
                remainingText={`${weightRemaining} ${unit} left`}
                reached={goalProgress.reached}
              />
            )}

            {bodyFatGoalProgress && (
              <GoalGaugeCard
                title="Body Fat Goal"
                targetLabel={`Target ${bodyFatGoalProgress.goalPct.toFixed(1)}%`}
                progress={bodyFatGoalProgress.progress}
                remainingText={`${Math.abs(roundTo(bodyFatGoalProgress.remainingPct, 1)).toFixed(1)}% left`}
                reached={bodyFatGoalProgress.reached}
              />
            )}

            {/* This Week Snapshot */}
            {weekCmp.currentWeek && (
              <section className="card" aria-label="This week summary">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '12px',
                  }}
                >
                  <h2 className="t-headline">This Week</h2>
                  <span className="t-footnote t-secondary">
                    {weekCmp.currentWeek.entryCount}{' '}
                    {weekCmp.currentWeek.entryCount === 1 ? 'reading' : 'readings'}
                  </span>
                </div>

                <div className="metrics-grid" style={{ marginBottom: '12px' }}>
                  <div className="metric-tile">
                    <div className="metric-tile-label">Avg Weight</div>
                    <div className="metric-tile-value">
                      {displayWeight(weekCmp.currentWeek.avgWeightKg, unit, 1).toFixed(1)} {unit}
                    </div>
                  </div>
                  <div className="metric-tile">
                    <div className="metric-tile-label">Avg Body Fat</div>
                    <div className="metric-tile-value">
                      {weekCmp.currentWeek.avgBodyFatPct != null
                        ? `${weekCmp.currentWeek.avgBodyFatPct.toFixed(1)}%`
                        : '—'}
                    </div>
                  </div>
                </div>

                {weekCmp.weightDeltaKg != null ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    <DirectionalBadge
                      variant="inline"
                      delta={convertDelta(weekCmp.weightDeltaKg)}
                      unitLabel={unit}
                      contextLabel="vs last week"
                    />
                    <DirectionalBadge
                      variant="inline"
                      delta={weekCmp.bodyFatDeltaPct}
                      unitLabel="%"
                      contextLabel="fat vs last week"
                    />
                  </div>
                ) : (
                  <p className="t-footnote t-secondary" style={{ margin: 0 }}>
                    Week-over-week delta appears once two weeks are logged.
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
