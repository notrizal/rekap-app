import { eq } from 'drizzle-orm';
import { DEFAULT_SETTINGS } from '../../config/defaults.js';
import { getDb } from '../pool.js';
import { appSettings } from '../schema.js';

export async function getAllSettings() {
  const db = getDb();
  const rows = await db.select().from(appSettings);
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    settings[row.setting_key] = Number(row.setting_value);
  }
  return settings;
}

export async function getSetting(key) {
  const db = getDb();
  const rows = await db
    .select({ setting_value: appSettings.setting_value })
    .from(appSettings)
    .where(eq(appSettings.setting_key, key))
    .limit(1);

  if (rows.length === 0) {
    return DEFAULT_SETTINGS[key] ?? null;
  }
  return Number(rows[0].setting_value);
}

export async function setSetting(key, value) {
  const db = getDb();
  await db
    .insert(appSettings)
    .values({ setting_key: key, setting_value: value })
    .onDuplicateKeyUpdate({ set: { setting_value: value } });
}
