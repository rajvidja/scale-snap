import { db, DEFAULT_SETTINGS, type UserSettings, type WeightEntry } from './db';

export async function getOrCreateSettings(): Promise<UserSettings> {
  const existing = await db.settings.get('default');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Omit<UserSettings, 'id'>>): Promise<UserSettings> {
  const current = await getOrCreateSettings();
  const next: UserSettings = { ...current, ...patch, id: 'default' };
  await db.settings.put(next);
  return next;
}

export async function addWeightEntry(
  input: Omit<WeightEntry, 'id' | 'createdAt'>
): Promise<number | undefined> {
  const now = new Date().toISOString();
  return db.entries.add({
    ...input,
    createdAt: now,
  });
}

export async function restoreWeightEntry(entry: WeightEntry): Promise<number | undefined> {
  return db.entries.put(entry);
}

export async function deleteWeightEntry(id: number): Promise<void> {
  await db.entries.delete(id);
}

export async function clearAllEntries(): Promise<void> {
  await db.entries.clear();
}
