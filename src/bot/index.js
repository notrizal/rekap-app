import { Bot } from 'grammy';
import { registerConfigHandlers } from './handlers/configHandler.js';
import { registerHelpHandler } from './handlers/helpHandler.js';
import { registerProductionHandler } from './handlers/productionHandler.js';
import { registerRekapHandler } from './handlers/rekapHandler.js';
import { registerRevisionHandlers } from './handlers/revisionHandler.js';
import { registerSalesHandler } from './handlers/salesHandler.js';
import { registerStatusHandler } from './handlers/statusHandler.js';
import { createAuthMiddleware } from './middleware/auth.js';

export function createBot(token, allowedUserId) {
  const bot = new Bot(token);

  bot.use(createAuthMiddleware(allowedUserId));

  registerHelpHandler(bot);
  registerConfigHandlers(bot);
  registerProductionHandler(bot);
  registerRevisionHandlers(bot);
  registerStatusHandler(bot);
  registerRekapHandler(bot);
  registerSalesHandler(bot);

  bot.catch(async (err) => {
    console.error('[Bot Error]', err.error || err);
    try {
      if (err.ctx && err.ctx.from?.id === allowedUserId) {
        await err.ctx.reply('❌ Terjadi kesalahan internal saat memproses pesan. Cek log terminal.');
      }
    } catch {
    }
  });

  return bot;
}
