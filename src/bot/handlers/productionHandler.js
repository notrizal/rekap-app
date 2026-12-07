import { saveProduction } from '../../services/productionService.js';
import { formatErrors, formatProductionSuccess } from '../formatters.js';

export function registerProductionHandler(bot) {
  bot.command('produksi', async (ctx) => {
    const rawText = ctx.message?.text || '';
    const result = await saveProduction(rawText);

    if (!result.ok) {
      await ctx.reply(formatErrors('Gagal menyimpan data produksi', result.errors), {
        parse_mode: 'HTML',
      });
      return;
    }

    await ctx.reply(formatProductionSuccess(result.summary, false), {
      parse_mode: 'HTML',
    });
  });
}
