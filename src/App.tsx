import { lazy, Suspense, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera } from 'lucide-react';
import { db, DEFAULT_SETTINGS } from './data/db';
import { getOrCreateSettings } from './data/entriesRepository';
import { ManualEntrySheet } from './features/entry/ManualEntrySheet';
import { HistoryScreen } from './features/history/HistoryScreen';
import { ScanConfirmationSheet } from './features/scanner/ScanConfirmationSheet';
import type { ScannedResult } from './features/scanner/ScaleScannerModal';
import type { ScanReadingType } from './features/scanner/ocrParser';
import { SettingsSheet } from './features/settings/SettingsSheet';
import { triggerDailyReminderIfDue } from './features/settings/reminderSupport';
import { TodayScreen } from './features/today/TodayScreen';
import { TabBar, type AppTab } from './ui/components/TabBar';
import { hapticTap } from './ui/utils/haptics';

const ScaleScannerModal = lazy(() =>
  import('./features/scanner/ScaleScannerModal').then((m) => ({
    default: m.ScaleScannerModal,
  }))
);
const TrendsScreen = lazy(() =>
  import('./features/trends/TrendsScreen').then((m) => ({
    default: m.TrendsScreen,
  }))
);

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [manualEntryOpen, setManualEntryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerInitialMode, setScannerInitialMode] = useState<ScanReadingType>('weight');
  const [scannerExistingWeightKg, setScannerExistingWeightKg] = useState<number | null>(null);
  const [scanConfirmResult, setScanConfirmResult] = useState<ScannedResult | null>(null);

  useEffect(() => {
    void getOrCreateSettings();
  }, []);

  const entries = useLiveQuery(() => db.entries.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('default'), [], DEFAULT_SETTINGS);

  const safeSettings = settings ?? DEFAULT_SETTINGS;

  useEffect(() => {
    void triggerDailyReminderIfDue(safeSettings.reminderEnabled, safeSettings.reminderTime);
  }, [safeSettings.reminderEnabled, safeSettings.reminderTime]);
  const anyModalOpen =
    manualEntryOpen || settingsOpen || scannerOpen || scanConfirmResult != null;

  const openWeightScanner = () => {
    setScannerInitialMode('weight');
    setScannerExistingWeightKg(null);
    setScannerOpen(true);
  };

  const openBodyFatRescan = (currentWeightKg: number | null) => {
    setScanConfirmResult(null);
    setScannerInitialMode('bodyFat');
    setScannerExistingWeightKg(currentWeightKg);
    setScannerOpen(true);
  };

  return (
    <div className="app-shell">
      {!anyModalOpen && <TabBar activeTab={activeTab} onSelectTab={setActiveTab} />}

      <main>
        {activeTab === 'today' && (
          <TodayScreen
            entries={entries}
            settings={safeSettings}
            onOpenScan={openWeightScanner}
            onOpenManualEntry={() => setManualEntryOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {activeTab === 'trends' && (
          <Suspense fallback={<div className="screen"><p className="t-subhead t-secondary">Loading trends…</p></div>}>
            <TrendsScreen
              entries={entries}
              settings={safeSettings}
              onGoToToday={() => setActiveTab('today')}
            />
          </Suspense>
        )}
        {activeTab === 'history' && (
          <HistoryScreen
            entries={entries}
            settings={safeSettings}
            onOpenManualEntry={() => setManualEntryOpen(true)}
          />
        )}
      </main>

      {!anyModalOpen && activeTab !== 'today' && (
        <button
          type="button"
          className="fab-scan"
          aria-label="Scan Scale"
          onClick={() => {
            hapticTap();
            openWeightScanner();
          }}
        >
          <Camera size={24} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}

      <Suspense fallback={null}>
        <ScaleScannerModal
          isOpen={scannerOpen}
          unit={safeSettings.unit}
          initialMode={scannerInitialMode}
          existingWeightKg={scannerExistingWeightKg}
          onClose={() => setScannerOpen(false)}
          onManualFallback={() => {
            setScannerOpen(false);
            setManualEntryOpen(true);
          }}
          onComplete={(result) => {
            setScannerOpen(false);
            setScanConfirmResult(result);
          }}
        />
      </Suspense>

      <ScanConfirmationSheet
        isOpen={scanConfirmResult != null}
        unit={safeSettings.unit}
        detectedWeightKg={scanConfirmResult?.weightKg ?? null}
        detectedBodyFatPct={scanConfirmResult?.bodyFatPct ?? null}
        photoDeleted={scanConfirmResult?.photoDeleted ?? true}
        onScanBodyFat={openBodyFatRescan}
        onClose={() => setScanConfirmResult(null)}
      />

      <ManualEntrySheet
        isOpen={manualEntryOpen}
        unit={safeSettings.unit}
        onClose={() => setManualEntryOpen(false)}
      />

      <SettingsSheet
        isOpen={settingsOpen}
        settings={safeSettings}
        entries={entries}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
