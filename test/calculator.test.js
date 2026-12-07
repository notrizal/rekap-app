import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CARGO_RATES,
  DEFAULT_MODAL_COSTS,
  DEFAULT_SETTINGS,
} from '../src/config/defaults.js';
import {
  buildBuyerAliasesMap,
  buildMonthlyReportData,
  computeDailyCargoSummary,
} from '../src/services/calculator.js';
import {
  buildCargoRatesMap,
  buildModalCostsMap,
  parseDailyMessage,
} from '../src/services/parser.js';

const cargoRatesMap = buildCargoRatesMap(DEFAULT_CARGO_RATES);
const modalCostsMap = buildModalCostsMap(DEFAULT_MODAL_COSTS);

test('computeDailyCargoSummary groups boxes by buyer and sums ceil(boxes/10)', () => {
  const input = `19/11/2026
BDJ 8 Iwan 3/4 128 160
PKN 10 Laduni 3/4 160 175
BTH 1 Hendarto 3/4 12 175
BTH 1 Hendarto 3/4 5 400 Gurame
BDJ 3 Iwan 3/4 48 160

TK 5 350`;

  const parsed = parseDailyMessage(input, { cargoRatesMap, modalCostsMap });
  assert.equal(parsed.ok, true);

  const summary = computeDailyCargoSummary(parsed.data.salesItems, DEFAULT_SETTINGS);
  // Iwan: 8+3 = 11 boxes -> 2; Laduni: 10 boxes -> 1; Hendarto: 1+1 = 2 boxes -> 1 => total 4
  assert.equal(summary.has_cargo, true);
  assert.equal(summary.pickup_fee, 200000);
  assert.equal(summary.quarantine_count, 4);
  assert.equal(summary.quarantine_unit_fee, 60000);
});

test('buildMonthlyReportData places Jemputan Kargo first and creates D before K rows', () => {
  const day1 = parseDailyMessage(
    `19/11/2026
BDJ 8 Iwan 3/4 128 160
BTH 1 Hendarto 3/4 5 400 Gurame

TK 5 350`,
    { cargoRatesMap, modalCostsMap }
  );
  const cargo1 = computeDailyCargoSummary(day1.data.salesItems, DEFAULT_SETTINGS);

  const report = buildMonthlyReportData({
    periodMonth: '2026-11',
    batches: [
      {
        sale_date: '2026-11-19',
        ...cargo1,
        salesItems: day1.data.salesItems,
        operationalCosts: day1.data.operationalCosts,
      },
    ],
    productionItems: [{ source_name: 'Ade', amount: 3500000 }],
    cargoRates: DEFAULT_CARGO_RATES,
    buyerAliasesMap: buildBuyerAliasesMap([{ short_name: 'Iwan', display_name: 'Mas Iwan' }]),
    settings: DEFAULT_SETTINGS,
  });

  assert.equal(report.tradeRows.length, 4);
  assert.equal(report.tradeRows[0].kode, 'D');
  assert.equal(report.tradeRows[0].keterangan, 'Ikan Patin');
  assert.equal(report.tradeRows[1].kode, 'K');
  assert.equal(report.tradeRows[1].keterangan, 'Ikan Patin (Mas Iwan / Banjarmasin)');
  assert.equal(report.tradeRows[2].kode, 'D');
  assert.equal(report.tradeRows[2].keterangan, 'Ikan Gurame');
  assert.equal(report.tradeRows[3].kode, 'K');
  assert.equal(report.tradeRows[3].keterangan, 'Ikan Gurame (Hendarto / Batam)');

  assert.deepEqual(
    report.operationalRows.map((r) => r.keterangan),
    ['Jemputan Kargo', 'Kargo BDJ', 'Kargo BTH', 'Karantina', 'Tenaga Kerja']
  );

  assert.equal(report.summary.totalPenjualan, 22480000);
  assert.equal(report.summary.totalModal, 10320000);
  assert.equal(report.summary.totalOpRows, 9456000);
  assert.equal(report.summary.totalBiayaOperasional, 9456000 + 1500000);
  assert.equal(report.summary.totalProduksi, 3500000);
});
