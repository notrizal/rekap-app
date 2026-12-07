import { sql } from 'drizzle-orm';
import { createBot } from './bot/index.js';
import { loadEnvConfig } from './config/env.js';
import { closePool, createPool, getDb } from './db/pool.js';

async function main() {
  const config = loadEnvConfig();

  console.log('[rekap-app] Connecting to TiDB Cloud...');
  createPool(config.tidb);
  await getDb().execute(sql`SELECT 1`);
  console.log('[rekap-app] Connected to TiDB Cloud (Drizzle ORM).');

  const bot = createBot(config.telegramBotToken, config.telegramUserId);

  const shutdown = async (signal) => {
    console.log(`\n[rekap-app] Received ${signal}, shutting down...`);
    try {
      await bot.stop();
    } catch {
    }
    await closePool();
    process.exit(0);
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  await bot.start({
    onStart: (botInfo) => {
      console.log(`[rekap-app] Telegram bot @${botInfo.username} is running (Long Polling).`);
    },
  });
}

main().catch(async (err) => {
  console.error('[rekap-app] Fatal startup error:', err);
  await closePool().catch(() => {});
  process.exit(1);
});
