import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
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
import { generateMonthlyExcelBuffer } from '../src/services/excelService.js';
import {
  buildCargoRatesMap,
  buildModalCostsMap,
  parseDailyMessage,
} from '../src/services/parser.js';

export function buildJuly2026SampleDataset() {
  const cargoRatesMap = buildCargoRatesMap(DEFAULT_CARGO_RATES);
  const modalCostsMap = buildModalCostsMap(DEFAULT_MODAL_COSTS);

  const buyerAliasesMap = buildBuyerAliasesMap([
    { short_name: 'Fauzan', display_name: 'H. Fauzan' },
  ]);

  const dailyMessages = [
    `14/07/2026
Jatiluhur Gani 3/4 120 100

Ongkir 650`,
    `16/07/2026
Tulungagung Imam 3/4 136 95

Bis 600
TK 200
Mobil 100`,
    `26/07/2026
BDJ 21 Fauzan 3/4 336 160

TK 4 200
K 100`,
    `27/07/2026
Jatiluhur Umar 3/4 119 100

Ongkir 850`,
    `28/07/2026
BDJ 10 Fauzan 3/4 160 160
BDJ 7 Fauzan 3/4 112 160
PKN 4 Sarjiman 3/4 64 175
TJQ 1 Taufiq 3/4 10 175
PGK 1 Hendry 3/4 16 150

TK 4 250
K 100`,
    `30/07/2026
Tulungagung Zakaria 3/4 133 105

Bis 550
TK 200
Mobil 100`,
    `31/07/2026
PKU 10 Kholil 3/4 200 135
BDJ 4 Iwan 3/4 64 160
PGK 1 Hendry 3/4 3 850 Gurame

TK 4 150
K 100`,
  ];

  const batches = dailyMessages.map((msg) => {
    const parsed = parseDailyMessage(msg, { cargoRatesMap, modalCostsMap });
    if (!parsed.ok) {
      throw new Error(`Failed parsing July sample: ${parsed.errors.join('; ')}`);
    }
    const cargoSummary = computeDailyCargoSummary(parsed.data.salesItems, DEFAULT_SETTINGS);
    return {
      sale_date: parsed.data.date.isoDate,
      ...cargoSummary,
      salesItems: parsed.data.salesItems,
      operationalCosts: parsed.data.operationalCosts,
    };
  });

  const productionItems = [
    { source_name: 'Jabluk', amount: 11160000 },
    { source_name: 'Ade', amount: 8200000 },
  ];

  return buildMonthlyReportData({
    periodMonth: '2026-07',
    batches,
    productionItems,
    cargoRates: DEFAULT_CARGO_RATES,
    buyerAliasesMap,
    settings: DEFAULT_SETTINGS,
  });
}

test('generateMonthlyExcelBuffer produces 4 sheets matching July 2026 reference figures', async () => {
  const reportData = buildJuly2026SampleDataset();

  assert.equal(reportData.summary.totalFishQty, 1473000);
  assert.equal(reportData.summary.totalPenjualan, 203205000);
  assert.equal(reportData.summary.totalModal, 96750000);
  assert.equal(reportData.summary.totalProduksi, 19360000);
  // Note: On 26/07/2026 H. Fauzan had 21 boxes -> Math.ceil(21/10) = 3 karantina (+60,000 vs old manual file)
  assert.equal(reportData.summary.totalOpRows, 56224000);

  const buffer = await generateMonthlyExcelBuffer(reportData);
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 5000);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  assert.deepEqual(
    wb.worksheets.map((ws) => ws.name),
    ['Tabel Jual Beli', 'Operasional & Pengiriman', 'Laporan', 'Acuan Harga']
  );
  assert.equal(wb.views[0].activeTab, 2);

  const wsJb = wb.getWorksheet('Tabel Jual Beli');
  assert.equal(wsJb.getCell('B2').value, 'Tabel Jual Beli Ikan PPIP');
  assert.equal(wsJb.getCell('E5').value, 'Ikan Patin');
  assert.equal(wsJb.getCell('E6').value, 'Ikan Patin (Gani / Jatiluhur)');

  const jbSubRow = 5 + reportData.tradeRows.length;
  assert.equal(wsJb.getCell(`H${jbSubRow}`).result, 203205000);
  assert.equal(wsJb.getCell(`I${jbSubRow}`).result, 96750000);

  const wsOps = wb.getWorksheet('Operasional & Pengiriman');
  assert.equal(wsOps.getCell('D5').value, 'Ongkir');
  assert.equal(wsOps.getCell('D9').value, 'Jemputan Kargo');
  assert.match(wsOps.getCell('F9').formula, /^VLOOKUP\(/);
  assert.equal(wsOps.getCell('F9').result, 200000);
  assert.equal(wsOps.getCell('D10').value, 'Kargo BDJ');

  const wsLap = wb.getWorksheet('Laporan');
  assert.equal(wsLap.getCell('B2').value, 'Pusat Pembenihan Ikan Patin');
  assert.equal(wsLap.getCell('B4').value, 'Juli 2026');
  assert.equal(wsLap.getCell('D8').result, 200655000);
  assert.equal(wsLap.getCell('D9').result, 2550000);
  assert.equal(wsLap.getCell('D10').result, 203205000);
  assert.equal(wsLap.getCell('D12').result, 95550000);
  assert.equal(wsLap.getCell('D13').result, 1200000);
  assert.equal(wsLap.getCell('D14').result, 96750000);

  const wsAcuan = wb.getWorksheet('Acuan Harga');
  assert.equal(wsAcuan.getCell('B3').value, 'Kargo KUL');
  assert.equal(wsAcuan.getCell('C3').value, 623200);
  assert.equal(wsAcuan.getCell('D3').value, 'Kuala Lumpur');
});

test('generateMonthlyExcelBuffer handles empty month without invalid ranges', async () => {
  const emptyReport = buildMonthlyReportData({
    periodMonth: '2026-12',
    batches: [],
    productionItems: [],
    cargoRates: DEFAULT_CARGO_RATES,
    buyerAliasesMap: new Map(),
    settings: DEFAULT_SETTINGS,
  });

  const buffer = await generateMonthlyExcelBuffer(emptyReport);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  assert.equal(wb.worksheets.length, 4);
});
