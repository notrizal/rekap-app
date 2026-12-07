import { withTransaction } from '../db/pool.js';
import * as buyersRepo from '../db/repositories/buyersRepo.js';
import * as cargoRatesRepo from '../db/repositories/cargoRatesRepo.js';
import * as dailyBatchRepo from '../db/repositories/dailyBatchRepo.js';
import * as modalCostsRepo from '../db/repositories/modalCostsRepo.js';
import * as productionRepo from '../db/repositories/productionRepo.js';
import * as settingsRepo from '../db/repositories/settingsRepo.js';
import {
  buildBuyerAliasesMap,
  buildMonthlyReportData,
  computeDailyCargoSummary,
} from './calculator.js';
import { generateMonthlyExcelBuffer } from './excelService.js';
import {
  buildCargoRatesMap,
  buildModalCostsMap,
  formatCanonicalDailyText,
  parseDailyMessage,
  parseDateDDMMYYYY,
  parseMonthMMYYYY,
} from './parser.js';

function summarizeBatchData(displayDate, isoDate, salesItems, operationalCosts, cargoSummary) {
  const totalSalesQty = salesItems.reduce((s, it) => s + it.qty, 0);
  const totalOmzet = salesItems.reduce((s, it) => s + it.qty * it.unit_price, 0);
  const totalModal = salesItems.reduce((s, it) => s + it.qty * it.modal_unit_price, 0);
  const cargoBoxCost = salesItems.reduce(
    (s, it) => s + (it.is_cargo ? it.box_count * it.cargo_rate : 0),
    0
  );
  const manualOpCost = operationalCosts.reduce((s, op) => s + op.qty * op.unit_cost, 0);
  const quarantineCost = cargoSummary.quarantine_count * cargoSummary.quarantine_unit_fee;
  const autoOpCost = cargoSummary.pickup_fee + cargoBoxCost + quarantineCost;

  return {
    displayDate,
    isoDate,
    salesCount: salesItems.length,
    totalSalesQty,
    totalOmzet,
    totalModal,
    hasCargo: cargoSummary.has_cargo,
    pickupFee: cargoSummary.pickup_fee,
    quarantineCount: cargoSummary.quarantine_count,
    quarantineUnitFee: cargoSummary.quarantine_unit_fee,
    quarantineCost,
    cargoBoxCost,
    manualOpCost,
    totalOpCost: manualOpCost + autoOpCost,
  };
}

function summarizeBatch(parsedData, cargoSummary) {
  return summarizeBatchData(
    parsedData.date.displayDate,
    parsedData.date.isoDate,
    parsedData.salesItems,
    parsedData.operationalCosts,
    cargoSummary
  );
}

function buildDailyCheckPayload(batch) {
  const [y, m, d] = batch.sale_date.split('-');
  const displayDate = `${d}/${m}/${y}`;
  const canonicalText = formatCanonicalDailyText({
    displayDate,
    salesItems: batch.salesItems,
    operationalCosts: batch.operationalCosts,
  });
  const summary = summarizeBatchData(
    displayDate,
    batch.sale_date,
    batch.salesItems,
    batch.operationalCosts,
    {
      has_cargo: batch.has_cargo,
      pickup_fee: batch.pickup_fee,
      quarantine_count: batch.quarantine_count,
      quarantine_unit_fee: batch.quarantine_unit_fee,
    }
  );
  return {
    displayDate,
    canonicalText,
    rawText: canonicalText,
    summary,
  };
}

export async function saveDailySale(rawText) {
  const firstLine = String(rawText || '').trim().split(/\r?\n/)[0] || '';
  const parsedDate = parseDateDDMMYYYY(firstLine);
  if (!parsedDate) {
    return {
      ok: false,
      errors: ['Baris 1: Tanggal tidak valid. Gunakan format D/M/YY atau DD/MM/YYYY (contoh: 7/12/26).'],
    };
  }

  const existing = await dailyBatchRepo.findByDate(parsedDate.isoDate);
  if (existing) {
    return {
      ok: false,
      duplicate: true,
      errors: [
        `Data tanggal ${parsedDate.displayDate} sudah ada di database. Gunakan /cek ${parsedDate.displayDate} untuk merevisi atau /hapus ${parsedDate.displayDate} untuk menghapus.`,
      ],
    };
  }

  const [{ rates }, modalRows, settings] = await Promise.all([
    cargoRatesRepo.ensureMonthRates(parsedDate.periodMonth),
    modalCostsRepo.getAllModalCosts(),
    settingsRepo.getAllSettings(),
  ]);

  const parsed = parseDailyMessage(rawText, {
    cargoRatesMap: buildCargoRatesMap(rates),
    modalCostsMap: buildModalCostsMap(modalRows),
  });

  if (!parsed.ok) {
    return parsed;
  }

  const cargoSummary = computeDailyCargoSummary(parsed.data.salesItems, settings);
  const batchData = {
    sale_date: parsed.data.date.isoDate,
    raw_text: parsed.data.rawText,
    ...cargoSummary,
  };

  await withTransaction(async (conn) => {
    await dailyBatchRepo.insertDailyBatch(
      conn,
      batchData,
      parsed.data.salesItems,
      parsed.data.operationalCosts
    );
  });

  return {
    ok: true,
    summary: summarizeBatch(parsed.data, cargoSummary),
  };
}

export async function reviseDailySale(rawText) {
  const firstLine = String(rawText || '').trim().split(/\r?\n/)[0] || '';
  const parsedDate = parseDateDDMMYYYY(firstLine);
  if (!parsedDate) {
    return {
      ok: false,
      errors: ['Baris 1 setelah /revisi harus berupa tanggal D/M/YY atau DD/MM/YYYY (contoh: 7/12/26).'],
    };
  }

  const existing = await dailyBatchRepo.findByDate(parsedDate.isoDate);
  if (!existing) {
    return {
      ok: false,
      errors: [
        `Data tanggal ${parsedDate.displayDate} belum tersimpan. Kirim sebagai pesan baru tanpa /revisi.`,
      ],
    };
  }

  const [{ rates }, modalRows, settings] = await Promise.all([
    cargoRatesRepo.ensureMonthRates(parsedDate.periodMonth),
    modalCostsRepo.getAllModalCosts(),
    settingsRepo.getAllSettings(),
  ]);

  const parsed = parseDailyMessage(rawText, {
    cargoRatesMap: buildCargoRatesMap(rates),
    modalCostsMap: buildModalCostsMap(modalRows),
  });

  if (!parsed.ok) {
    return parsed;
  }

  const cargoSummary = computeDailyCargoSummary(parsed.data.salesItems, settings);
  const batchData = {
    sale_date: parsed.data.date.isoDate,
    raw_text: parsed.data.rawText,
    ...cargoSummary,
  };

  await withTransaction(async (conn) => {
    await dailyBatchRepo.replaceDailyBatch(
      conn,
      existing.id,
      batchData,
      parsed.data.salesItems,
      parsed.data.operationalCosts
    );
  });

  return {
    ok: true,
    summary: summarizeBatch(parsed.data, cargoSummary),
  };
}

export async function getDailyRaw(dateStr) {
  const parsedDate = parseDateDDMMYYYY(dateStr);
  if (!parsedDate) {
    return { ok: false, error: 'Format tanggal tidak valid. Gunakan D/M/YY atau DD/MM/YYYY (contoh: 7/12/26).' };
  }
  const existing = await dailyBatchRepo.getBatchWithDetailsByDate(parsedDate.isoDate);
  if (!existing) {
    return { ok: false, error: `Data tanggal ${parsedDate.displayDate} tidak ditemukan.` };
  }
  return { ok: true, ...buildDailyCheckPayload(existing) };
}

export async function getMonthlyDailyDetails(monthStr) {
  const parsedMonth = parseMonthMMYYYY(monthStr);
  if (!parsedMonth) {
    return { ok: false, error: 'Format bulan tidak valid. Gunakan M/YY atau MM/YYYY (contoh: 12/26).' };
  }
  const batches = await dailyBatchRepo.getMonthlyBatchesWithDetails(parsedMonth.periodMonth);
  const days = batches.map(buildDailyCheckPayload);
  return { ok: true, monthInfo: parsedMonth, days };
}

export async function deleteDailySale(dateStr) {
  const parsedDate = parseDateDDMMYYYY(dateStr);
  if (!parsedDate) {
    return { ok: false, error: 'Format tanggal tidak valid. Gunakan D/M/YY atau DD/MM/YYYY (contoh: 7/12/26).' };
  }
  const deleted = await dailyBatchRepo.deleteByDate(parsedDate.isoDate);
  if (!deleted) {
    return { ok: false, error: `Data tanggal ${parsedDate.displayDate} tidak ditemukan.` };
  }
  return { ok: true, displayDate: parsedDate.displayDate };
}

export async function getMonthlyStatus(monthStr) {
  const parsedMonth = parseMonthMMYYYY(monthStr);
  if (!parsedMonth) {
    return { ok: false, error: 'Format bulan tidak valid. Gunakan M/YY atau MM/YYYY (contoh: 12/26).' };
  }

  const [batches, prodData, { rates }, buyerAliases, settings] = await Promise.all([
    dailyBatchRepo.getMonthlyBatchesWithDetails(parsedMonth.periodMonth),
    productionRepo.getMonthlyProductionWithItems(parsedMonth.periodMonth),
    cargoRatesRepo.ensureMonthRates(parsedMonth.periodMonth),
    buyersRepo.getAllBuyerAliases(),
    settingsRepo.getAllSettings(),
  ]);

  const reportData = buildMonthlyReportData({
    periodMonth: parsedMonth.periodMonth,
    batches,
    productionItems: prodData.items,
    cargoRates: rates,
    buyerAliasesMap: buildBuyerAliasesMap(buyerAliases),
    settings,
  });

  const dates = batches.map((b) => {
    const [y, m, d] = b.sale_date.split('-');
    return `${d}/${m}/${y}`;
  });

  return {
    ok: true,
    monthInfo: parsedMonth,
    dates,
    hasProduction: Boolean(prodData.batch),
    productionCount: prodData.items.length,
    summary: reportData.summary,
  };
}

export async function generateMonthlyRekap(monthStr) {
  const parsedMonth = parseMonthMMYYYY(monthStr);
  if (!parsedMonth) {
    return { ok: false, error: 'Format bulan tidak valid. Gunakan M/YY atau MM/YYYY (contoh: 12/26).' };
  }

  const [batches, prodData, { rates }, buyerAliases, settings] = await Promise.all([
    dailyBatchRepo.getMonthlyBatchesWithDetails(parsedMonth.periodMonth),
    productionRepo.getMonthlyProductionWithItems(parsedMonth.periodMonth),
    cargoRatesRepo.ensureMonthRates(parsedMonth.periodMonth),
    buyersRepo.getAllBuyerAliases(),
    settingsRepo.getAllSettings(),
  ]);

  const isEmpty = batches.length === 0 && prodData.items.length === 0;

  const reportData = buildMonthlyReportData({
    periodMonth: parsedMonth.periodMonth,
    batches,
    productionItems: prodData.items,
    cargoRates: rates,
    buyerAliasesMap: buildBuyerAliasesMap(buyerAliases),
    settings,
  });

  const buffer = await generateMonthlyExcelBuffer(reportData);
  const fileName = `Transaksi Patin Bulan ${parsedMonth.label}.xlsx`;

  return {
    ok: true,
    fileName,
    buffer,
    monthInfo: parsedMonth,
    batchCount: batches.length,
    isEmpty,
    summary: reportData.summary,
  };
}
