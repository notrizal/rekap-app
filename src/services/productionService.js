import { withTransaction } from '../db/pool.js';
import * as productionRepo from '../db/repositories/productionRepo.js';
import {
  formatCanonicalProductionText,
  parseMonthMMYYYY,
  parseProductionMessage,
} from './parser.js';

export async function saveProduction(rawText) {
  const parsed = parseProductionMessage(rawText);
  if (!parsed.ok) {
    return parsed;
  }

  const existing = await productionRepo.findByMonth(parsed.data.month.periodMonth);
  if (existing) {
    return {
      ok: false,
      duplicate: true,
      errors: [
        `Data produksi bulan ${parsed.data.month.displayMonth} sudah ada di database. Gunakan /cek produksi ${parsed.data.month.displayMonth} untuk merevisi atau /hapus produksi ${parsed.data.month.displayMonth} untuk menghapus.`,
      ],
    };
  }

  await withTransaction(async (conn) => {
    await productionRepo.insertProduction(
      conn,
      parsed.data.month.periodMonth,
      parsed.data.rawText,
      parsed.data.items
    );
  });

  const totalAmount = parsed.data.items.reduce((s, it) => s + it.amount, 0);
  return {
    ok: true,
    summary: {
      displayMonth: parsed.data.month.displayMonth,
      label: parsed.data.month.label,
      itemCount: parsed.data.items.length,
      totalAmount,
    },
  };
}

export async function reviseProduction(rawText) {
  const parsed = parseProductionMessage(rawText);
  if (!parsed.ok) {
    return parsed;
  }

  const existing = await productionRepo.findByMonth(parsed.data.month.periodMonth);
  if (!existing) {
    return {
      ok: false,
      errors: [
        `Data produksi bulan ${parsed.data.month.displayMonth} belum tersimpan. Kirim dengan /produksi ${parsed.data.month.displayMonth} tanpa /revisi.`,
      ],
    };
  }

  await withTransaction(async (conn) => {
    await productionRepo.replaceProduction(
      conn,
      existing.id,
      parsed.data.rawText,
      parsed.data.items
    );
  });

  const totalAmount = parsed.data.items.reduce((s, it) => s + it.amount, 0);
  return {
    ok: true,
    summary: {
      displayMonth: parsed.data.month.displayMonth,
      label: parsed.data.month.label,
      itemCount: parsed.data.items.length,
      totalAmount,
    },
  };
}

export async function getProductionRaw(monthStr) {
  const parsedMonth = parseMonthMMYYYY(monthStr);
  if (!parsedMonth) {
    return { ok: false, error: 'Format bulan tidak valid. Gunakan M/YY atau MM/YYYY (contoh: 12/26).' };
  }
  const { batch, items } = await productionRepo.getMonthlyProductionWithItems(
    parsedMonth.periodMonth
  );
  if (!batch) {
    return {
      ok: false,
      error: `Data produksi bulan ${parsedMonth.displayMonth} tidak ditemukan.`,
    };
  }
  const rawText = formatCanonicalProductionText({
    displayMonth: parsedMonth.displayMonth,
    items,
  });
  const totalAmount = items.reduce((s, it) => s + it.amount, 0);
  return {
    ok: true,
    displayMonth: parsedMonth.displayMonth,
    label: parsedMonth.label,
    rawText,
    itemCount: items.length,
    totalAmount,
  };
}

export async function deleteProduction(monthStr) {
  const parsedMonth = parseMonthMMYYYY(monthStr);
  if (!parsedMonth) {
    return { ok: false, error: 'Format bulan tidak valid. Gunakan M/YY atau MM/YYYY (contoh: 12/26).' };
  }
  const deleted = await productionRepo.deleteByMonth(parsedMonth.periodMonth);
  if (!deleted) {
    return {
      ok: false,
      error: `Data produksi bulan ${parsedMonth.displayMonth} tidak ditemukan.`,
    };
  }
  return { ok: true, displayMonth: parsedMonth.displayMonth };
}
