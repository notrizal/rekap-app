import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_MODAL_COSTS, DEFAULT_SETTINGS } from '../config/defaults.js';
import { loadEnvConfig } from '../config/env.js';
import { closePool, createPool, getDb } from './pool.js';
import { appSettings, fishModalCosts } from './schema.js';

export async function seedDefaults() {
  const db = getDb();

  const settingsRows = Object.entries(DEFAULT_SETTINGS).map(([setting_key, setting_value]) => ({
    setting_key,
    setting_value,
  }));

  if (settingsRows.length > 0) {
    await db.insert(appSettings).ignore().values(settingsRows);
  }

  if (DEFAULT_MODAL_COSTS.length > 0) {
    await db.insert(fishModalCosts).ignore().values(DEFAULT_MODAL_COSTS);
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  try {
    const config = loadEnvConfig();
    createPool(config.tidb);
    await seedDefaults();
    console.log('[rekap-app] Default settings & modal costs seeded.');
    await closePool();
  } catch (err) {
    console.error('[rekap-app] Seed error:', err);
    await closePool().catch(() => {});
    process.exit(1);
  }
}
