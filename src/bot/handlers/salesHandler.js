import { saveDailySale } from '../../services/salesService.js';
import { formatDailySuccess, formatErrors } from '../formatters.js';

export function registerSalesHandler(bot) {
  bot.on('message:text', async (ctx) => {
    const text = (ctx.message.text || '').trim();
    if (!text) return;

    if (text.startsWith('/')) {
      await ctx.reply('❓ Perintah tidak dikenal. Kirim <code>/help</code> untuk melihat daftar perintah.', {
        parse_mode: 'HTML',
      });
      return;
    }

    if (/^\d{1,2}\/\d{1,2}\/\d{2}(?:\d{2})?\b/.test(text)) {
      const result = await saveDailySale(text);
      if (!result.ok) {
        await ctx.reply(formatErrors('Data penjualan ditolak', result.errors), {
          parse_mode: 'HTML',
        });
        return;
      }
      await ctx.reply(formatDailySuccess(result.summary, false), {
        parse_mode: 'HTML',
      });
      return;
    }

    await ctx.reply(
      'ℹ️ Untuk input penjualan, baris pertama harus berupa tanggal (misal <code>7/12/26</code> atau <code>07/12/2026</code>).\nKirim <code>/help</code> untuk melihat panduan lengkap.',
      { parse_mode: 'HTML' }
    );
  });
}
