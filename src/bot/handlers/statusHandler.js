import { getMonthlyStatus } from '../../services/salesService.js';
import { escapeHtml, formatNum, formatRp } from '../formatters.js';

export function registerStatusHandler(bot) {
  bot.command('status', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length !== 2) {
      await ctx.reply('⚠️ Gunakan: <code>/status MM/YYYY</code> (contoh: <code>/status 11/2026</code>)', {
        parse_mode: 'HTML',
      });
      return;
    }

    const res = await getMonthlyStatus(parts[1]);
    if (!res.ok) {
      await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
      return;
    }

    const datesList =
      res.dates.length > 0 ? res.dates.map((d) => `<code>${escapeHtml(d)}</code>`).join(', ') : '<i>Belum ada</i>';
    const prodStatus = res.hasProduction
      ? `✅ Sudah (${res.productionCount} sumber)`
      : '❌ Belum diinput';

    const s = res.summary;
    const msg = [
      `📊 <b>Status Bulan ${escapeHtml(res.monthInfo.label)} (${escapeHtml(res.monthInfo.displayMonth)})</b>`,
      '',
      `• <b>Tanggal masuk (${res.dates.length}):</b> ${datesList}`,
      `• <b>Input Produksi:</b> ${prodStatus}`,
      '',
      '<b>Ringkasan Sementara:</b>',
      `• Total Ikan: <b>${formatNum(s.totalFishQty)} ekor</b>`,
      `• Total Penjualan: <b>${formatRp(s.totalPenjualan)}</b>`,
      `• Total Modal: <b>${formatRp(s.totalModal)}</b>`,
      `• Biaya Operasional (+Admin): <b>${formatRp(s.totalBiayaOperasional)}</b>`,
      `• Laba Penjualan: <b>${formatRp(s.labaPenjualan)}</b>`,
      `• Total Produksi: <b>${formatRp(s.totalProduksi)}</b>`,
      `• <b>Laba Akhir: ${formatRp(s.labaAkhir)}</b>`,
    ].join('\n');

    await ctx.reply(msg, { parse_mode: 'HTML' });
  });
}
