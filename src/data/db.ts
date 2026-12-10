import Dexie, { type EntityTable } from 'dexie';

export type WeightUnit = 'kg' | 'lb';
export type EntrySource = 'scan' | 'manual';

export interface WeightEntry {
  id?: number;
  weightKg: number;
  bodyFatPct: number | null;
  recordedAt: string; // ISO 8601 timestamp
  source: EntrySource;
  note: string;
  createdAt: string;
}

export interface UserSettings {
  id: 'default';
  unit: WeightUnit;
  goalWeightKg: number | null;
  goalBodyFatPct: number | null;
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm
  lastBackupAt: string | null;
}

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  unit: 'kg',
  goalWeightKg: null,
  goalBodyFatPct: null,
  reminderEnabled: false,
  reminderTime: '08:00',
  lastBackupAt: null,
};

export class ScaleSnapDatabase extends Dexie {
  entries!: EntityTable<WeightEntry, 'id'>;
  settings!: EntityTable<UserSettings, 'id'>;

  constructor() {
    super('scale_snap_db');
    this.version(1).stores({
      entries: '++id, recordedAt, createdAt, source',
      settings: 'id',
    });
  }
}

export const db = new ScaleSnapDatabase();
