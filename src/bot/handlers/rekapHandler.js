import { InputFile } from 'grammy';
import { generateMonthlyRekap } from '../../services/salesService.js';
import { escapeHtml, formatRp } from '../formatters.js';

export function registerRekapHandler(bot) {
  bot.command('rekap', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length !== 2) {
      await ctx.reply('⚠️ Gunakan: <code>/rekap MM/YYYY</code> (contoh: <code>/rekap 11/2026</code>)', {
        parse_mode: 'HTML',
      });
      return;
    }

    const res = await generateMonthlyRekap(parts[1]);
    if (!res.ok) {
      await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
      return;
    }

    const s = res.summary;
    const captionLines = [
      `📊 Rekap ${res.monthInfo.label} (${res.batchCount} hari transaksi)`,
    ];
    if (res.isEmpty) {
      captionLines.push('(Belum ada transaksi / data kosong)');
    }
    captionLines.push(
      `Penjualan: ${formatRp(s.totalPenjualan)}`,
      `Total Biaya: ${formatRp(s.totalBiaya)}`,
      `Produksi: ${formatRp(s.totalProduksi)}`,
      `Laba Akhir: ${formatRp(s.labaAkhir)}`
    );
    const caption = captionLines.join('\n');

    await ctx.replyWithDocument(new InputFile(res.buffer, res.fileName), {
      caption,
    });
  });
}
