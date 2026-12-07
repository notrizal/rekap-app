import * as buyersRepo from '../../db/repositories/buyersRepo.js';
import * as cargoRatesRepo from '../../db/repositories/cargoRatesRepo.js';
import * as modalCostsRepo from '../../db/repositories/modalCostsRepo.js';
import * as settingsRepo from '../../db/repositories/settingsRepo.js';
import {
  normalizeAmount,
  normalizeFishType,
  parseMonthMMYYYY,
  parseStrictNonNegativeInt,
  parseStrictPositiveInt,
} from '../../services/parser.js';
import { escapeHtml, formatRp } from '../formatters.js';

export function registerConfigHandlers(bot) {
  bot.command('tarif', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length < 2) {
      await ctx.reply(
        '⚠️ Gunakan:\n• <code>/tarif MM/YYYY</code>\n• <code>/tarif MM/YYYY KODE HARGA [Kota]</code>',
        { parse_mode: 'HTML' }
      );
      return;
    }

    const parsedMonth = parseMonthMMYYYY(parts[1]);
    if (!parsedMonth) {
      await ctx.reply('❌ Format bulan tidak valid. Contoh: <code>/tarif 11/2026</code>', {
        parse_mode: 'HTML',
      });
      return;
    }

    if (parts.length === 2) {
      const { rates, source } = await cargoRatesRepo.ensureMonthRates(parsedMonth.periodMonth);
      const lines = rates.map(
        (r) =>
          `• <b>${escapeHtml(r.cargo_code)}</b> (${escapeHtml(r.city_name)}): ${formatRp(r.rate_per_box)}/box`
      );
      const note =
        source.startsWith('copied:')
          ? `\n<i>(Otomatis disalin dari bulan ${escapeHtml(source.slice(7))})</i>`
          : source === 'seeded'
            ? '\n<i>(Diisi dari daftar acuan awal)</i>'
            : '';
      await ctx.reply(
        `📦 <b>Tarif Kargo ${escapeHtml(parsedMonth.label)} (${escapeHtml(parsedMonth.displayMonth)})</b>${note}\n\n${lines.join('\n')}`,
        { parse_mode: 'HTML' }
      );
      return;
    }

    if (parts.length < 4) {
      await ctx.reply(
        '⚠️ Format ubah tarif: <code>/tarif MM/YYYY KODE HARGA [Kota]</code>\nContoh: <code>/tarif 11/2026 BDJ 822000 Banjarmasin</code>',
        { parse_mode: 'HTML' }
      );
      return;
    }

    const code = parts[2].toUpperCase();
    const price = normalizeAmount(parts[3]);
    if (!price) {
      await ctx.reply('❌ Nominal tarif tidak valid.', { parse_mode: 'HTML' });
      return;
    }

    const cityName = parts.length > 4 ? parts.slice(4).join(' ') : null;
    const saved = await cargoRatesRepo.upsertRate(
      parsedMonth.periodMonth,
      code,
      price,
      cityName
    );

    await ctx.reply(
      `✅ Tarif <b>${escapeHtml(saved.cargo_code)}</b> (${escapeHtml(saved.city_name)}) untuk <b>${escapeHtml(parsedMonth.displayMonth)}</b> disimpan: <b>${formatRp(saved.rate_per_box)}/box</b>`,
      { parse_mode: 'HTML' }
    );
  });

  bot.command('modal', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length === 1) {
      const rows = await modalCostsRepo.getAllModalCosts();
      if (rows.length === 0) {
        await ctx.reply('ℹ️ Belum ada data harga modal ikan.');
        return;
      }
      const lines = rows.map(
        (r) =>
          `• <b>${escapeHtml(r.fish_type)}</b> (${escapeHtml(r.fish_size)}): ${formatRp(r.modal_price)}/ekor`
      );
      await ctx.reply(`🐟 <b>Master Harga Modal Ikan</b>\n\n${lines.join('\n')}`, {
        parse_mode: 'HTML',
      });
      return;
    }

    if (parts.length === 4 && parts[1].toLowerCase() === 'hapus') {
      const fishType = normalizeFishType(parts[2]);
      const fishSize = parts[3];
      const deleted = await modalCostsRepo.deleteModalCost(fishType, fishSize);
      if (!deleted) {
        await ctx.reply(
          `❌ Harga modal <b>${escapeHtml(fishType)}</b> ukuran <b>${escapeHtml(fishSize)}</b> tidak ditemukan.`,
          { parse_mode: 'HTML' }
        );
        return;
      }
      await ctx.reply(
        `🗑️ Harga modal <b>${escapeHtml(fishType)}</b> (${escapeHtml(fishSize)}) berhasil dihapus.`,
        { parse_mode: 'HTML' }
      );
      return;
    }

    if (parts.length === 4) {
      const fishType = normalizeFishType(parts[1]);
      const fishSize = parts[2];
      const price = parseStrictPositiveInt(parts[3]);
      if (!price) {
        await ctx.reply(
          '❌ Harga modal harus bilangan bulat positif (dibaca apa adanya, misal <code>65</code> atau <code>400</code>).',
          { parse_mode: 'HTML' }
        );
        return;
      }
      await modalCostsRepo.upsertModalCost(fishType, fishSize, price);
      await ctx.reply(
        `✅ Harga modal <b>${escapeHtml(fishType)}</b> ukuran <b>${escapeHtml(fishSize)}</b> disimpan: <b>${formatRp(price)}/ekor</b>`,
        { parse_mode: 'HTML' }
      );
      return;
    }

    await ctx.reply(
      '⚠️ Gunakan:\n• <code>/modal</code>\n• <code>/modal Patin 3/4 65</code>\n• <code>/modal hapus Patin 3/4</code>',
      { parse_mode: 'HTML' }
    );
  });

  bot.command('pembeli', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length === 1) {
      const rows = await buyersRepo.getAllBuyerAliases();
      if (rows.length === 0) {
        await ctx.reply(
          'ℹ️ Belum ada alias nama pembeli.\nContoh tambah: <code>/pembeli Fauzan H. Fauzan</code>',
          { parse_mode: 'HTML' }
        );
        return;
      }
      const lines = rows.map(
        (r) => `• <code>${escapeHtml(r.short_name)}</code> → <b>${escapeHtml(r.display_name)}</b>`
      );
      await ctx.reply(`👤 <b>Alias Nama Pembeli</b>\n\n${lines.join('\n')}`, {
        parse_mode: 'HTML',
      });
      return;
    }

    if (parts.length === 3 && parts[1].toLowerCase() === 'hapus') {
      const shortName = parts[2];
      const deleted = await buyersRepo.deleteBuyerAlias(shortName);
      if (!deleted) {
        await ctx.reply(`❌ Alias pembeli <code>${escapeHtml(shortName)}</code> tidak ditemukan.`, {
          parse_mode: 'HTML',
        });
        return;
      }
      await ctx.reply(`🗑️ Alias pembeli <code>${escapeHtml(shortName)}</code> berhasil dihapus.`, {
        parse_mode: 'HTML',
      });
      return;
    }

    if (parts.length >= 3) {
      const shortName = parts[1];
      const displayName = parts.slice(2).join(' ');
      await buyersRepo.upsertBuyerAlias(shortName, displayName);
      await ctx.reply(
        `✅ Alias pembeli disimpan: <code>${escapeHtml(shortName)}</code> → <b>${escapeHtml(displayName)}</b>`,
        { parse_mode: 'HTML' }
      );
      return;
    }

    await ctx.reply(
      '⚠️ Gunakan:\n• <code>/pembeli</code>\n• <code>/pembeli Fauzan H. Fauzan</code>\n• <code>/pembeli hapus Fauzan</code>',
      { parse_mode: 'HTML' }
    );
  });

  bot.command('set', async (ctx) => {
    const raw = (ctx.message?.text || '').trim();
    const parts = raw.split(/\s+/);

    if (parts.length !== 3) {
      const settings = await settingsRepo.getAllSettings();
      await ctx.reply(
        [
          '⚙️ <b>Pengaturan Default Saat Ini:</b>',
          `• Jemputan Kargo: <b>${formatRp(settings.pickup_fee)}</b>`,
          `• Karantina (/10 box): <b>${formatRp(settings.quarantine_fee)}</b>`,
          `• Gaji Admin: <b>${formatRp(settings.admin_salary)}</b>`,
          '',
          'Ubah dengan: <code>/set jemputan 200000</code>, <code>/set karantina 60000</code>, atau <code>/set admin 1500000</code>',
        ].join('\n'),
        { parse_mode: 'HTML' }
      );
      return;
    }

    const keyArg = parts[1].toLowerCase();
    const keyMap = {
      jemputan: { dbKey: 'pickup_fee', label: 'Biaya Jemputan Kargo' },
      karantina: { dbKey: 'quarantine_fee', label: 'Biaya Karantina per 10 box' },
      admin: { dbKey: 'admin_salary', label: 'Gaji Admin' },
    };

    const target = keyMap[keyArg];
    if (!target) {
      await ctx.reply(
        '❌ Kunci tidak dikenal. Pilihan: <code>jemputan</code>, <code>karantina</code>, <code>admin</code>.',
        { parse_mode: 'HTML' }
      );
      return;
    }

    let value;
    if (keyArg === 'admin' && parts[2] === '0') {
      value = 0;
    } else {
      value =
        keyArg === 'admin'
          ? normalizeAmount(parts[2]) ?? parseStrictNonNegativeInt(parts[2])
          : normalizeAmount(parts[2]);
    }

    if (value === null || value === undefined || value < 0) {
      await ctx.reply('❌ Nominal tidak valid.', { parse_mode: 'HTML' });
      return;
    }

    await settingsRepo.setSetting(target.dbKey, value);
    await ctx.reply(`✅ <b>${escapeHtml(target.label)}</b> diubah menjadi <b>${formatRp(value)}</b>`, {
      parse_mode: 'HTML',
    });
  });
}
