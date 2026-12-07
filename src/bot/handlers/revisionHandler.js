import {
  parseDateDDMMYYYY,
  parseMonthMMYYYY,
} from '../../services/parser.js';
import {
  deleteProduction,
  getProductionRaw,
  reviseProduction,
} from '../../services/productionService.js';
import {
  deleteDailySale,
  getDailyRaw,
  getMonthlyDailyDetails,
  reviseDailySale,
} from '../../services/salesService.js';
import {
  escapeHtml,
  formatDailyCheckMessage,
  formatDailySuccess,
  formatErrors,
  formatProductionSuccess,
  formatRp,
} from '../formatters.js';

export function registerRevisionHandlers(bot) {
  bot.command('cek', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length === 2) {
      const target = parts[1];

      if (parseDateDDMMYYYY(target)) {
        const res = await getDailyRaw(target);
        if (!res.ok) {
          await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
          return;
        }
        await ctx.reply(formatDailyCheckMessage(res), { parse_mode: 'HTML' });
        return;
      }

      if (parseMonthMMYYYY(target)) {
        const res = await getMonthlyDailyDetails(target);
        if (!res.ok) {
          await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
          return;
        }
        if (res.days.length === 0) {
          await ctx.reply(
            `ℹ️ Belum ada data penjualan untuk bulan <b>${escapeHtml(res.monthInfo.label)} (${escapeHtml(res.monthInfo.displayMonth)})</b>.`,
            { parse_mode: 'HTML' }
          );
          return;
        }

        await ctx.reply(
          `📅 <b>Ditemukan ${res.days.length} hari transaksi di ${escapeHtml(res.monthInfo.label)}</b> (1 pesan per tanggal, siap copy untuk <code>/revisi</code>):`,
          { parse_mode: 'HTML' }
        );

        for (const day of res.days) {
          await ctx.reply(formatDailyCheckMessage(day), { parse_mode: 'HTML' });
        }
        return;
      }

      await ctx.reply(
        '❌ Format tidak valid. Gunakan:\n• <code>/cek 7/12/26</code> (1 tanggal)\n• <code>/cek 12/26</code> (semua tanggal 1 bulan)\n• <code>/cek produksi 12/26</code>',
        { parse_mode: 'HTML' }
      );
      return;
    }

    if (parts.length === 3 && parts[1].toLowerCase() === 'produksi') {
      const res = await getProductionRaw(parts[2]);
      if (!res.ok) {
        await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
        return;
      }
      const copyText = `/revisi\n${res.rawText}`;
      await ctx.reply(
        `📋 <b>Data produksi ${escapeHtml(res.label)} (${escapeHtml(res.displayMonth)})</b> (${res.itemCount} sumber · Total: <b>${formatRp(res.totalAmount)}</b>)\n\n<pre>${escapeHtml(copyText)}</pre>`,
        { parse_mode: 'HTML' }
      );
      return;
    }

    await ctx.reply(
      '⚠️ Gunakan:\n• <code>/cek 7/12/26</code> (1 tanggal)\n• <code>/cek 12/26</code> (semua tanggal 1 bulan)\n• <code>/cek produksi 12/26</code>',
      { parse_mode: 'HTML' }
    );
  });

  bot.command('revisi', async (ctx) => {
    const rawText = (ctx.message?.text || '').replace(/\r\n/g, '\n');
    const firstNewline = rawText.indexOf('\n');
    if (firstNewline === -1) {
      await ctx.reply(
        '⚠️ Sertakan data di baris baru setelah <code>/revisi</code>. Ambil formatnya lewat <code>/cek</code>.',
        { parse_mode: 'HTML' }
      );
      return;
    }

    const body = rawText.slice(firstNewline + 1).trim();
    if (!body) {
      await ctx.reply('⚠️ Isi revisi kosong.', { parse_mode: 'HTML' });
      return;
    }

    if (/^\/produksi\b/i.test(body)) {
      const res = await reviseProduction(body);
      if (!res.ok) {
        await ctx.reply(formatErrors('Revisi produksi ditolak (data lama tetap aman)', res.errors), {
          parse_mode: 'HTML',
        });
        return;
      }
      await ctx.reply(formatProductionSuccess(res.summary, true), {
        parse_mode: 'HTML',
      });
      return;
    }

    const res = await reviseDailySale(body);
    if (!res.ok) {
      await ctx.reply(formatErrors('Revisi penjualan ditolak (data lama tetap aman)', res.errors), {
        parse_mode: 'HTML',
      });
      return;
    }
    await ctx.reply(formatDailySuccess(res.summary, true), {
      parse_mode: 'HTML',
    });
  });

  bot.command('hapus', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length === 2) {
      const res = await deleteDailySale(parts[1]);
      if (!res.ok) {
        await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
        return;
      }
      await ctx.reply(`🗑️ Data penjualan tanggal <b>${escapeHtml(res.displayDate)}</b> berhasil dihapus.`, {
        parse_mode: 'HTML',
      });
      return;
    }

    if (parts.length === 3 && parts[1].toLowerCase() === 'produksi') {
      const res = await deleteProduction(parts[2]);
      if (!res.ok) {
        await ctx.reply(`❌ ${escapeHtml(res.error)}`, { parse_mode: 'HTML' });
        return;
      }
      await ctx.reply(`🗑️ Data produksi bulan <b>${escapeHtml(res.displayMonth)}</b> berhasil dihapus.`, {
        parse_mode: 'HTML',
      });
      return;
    }

    await ctx.reply(
      '⚠️ Gunakan:\n• <code>/hapus 7/12/26</code>\n• <code>/hapus produksi 12/26</code>',
      { parse_mode: 'HTML' }
    );
  });
}
