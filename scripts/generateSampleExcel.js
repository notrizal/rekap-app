import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  parseProductionMessage,
} from '../src/services/parser.js';
import { buildJuly2026SampleDataset } from '../test/excelService.test.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tmpDir = path.resolve(__dirname, '../tmp');

function buildNovember2026SampleDataset() {
  const cargoRatesMap = buildCargoRatesMap(DEFAULT_CARGO_RATES);
  const modalCostsMap = buildModalCostsMap(DEFAULT_MODAL_COSTS);

  const day1 = parseDailyMessage(
    `19/11/2026
BDJ 8 Iwan 3/4 128 160
PKN 10 Laduni 3/4 160 175
BTH 1 Hendarto 3/4 12 175
BTH 1 Hendarto 3/4 5 400 Gurame

TK 5 350
K 200`,
    { cargoRatesMap, modalCostsMap }
  );
  const day2 = parseDailyMessage(
    `30/11/2026
Jatiluhur Umar 3/4 150 100
Tulungagung Imam 3/4 50 95

Bis 200
Mobil 100`,
    { cargoRatesMap, modalCostsMap }
  );

  const prod = parseProductionMessage(`/produksi 11/2026
Ade 3500000
Inu 5900000
Jabluk 7000000`);

  const batches = [day1, day2].map((res) => ({
    sale_date: res.data.date.isoDate,
    ...computeDailyCargoSummary(res.data.salesItems, DEFAULT_SETTINGS),
    salesItems: res.data.salesItems,
    operationalCosts: res.data.operationalCosts,
  }));

  return buildMonthlyReportData({
    periodMonth: '2026-11',
    batches,
    productionItems: prod.data.items,
    cargoRates: DEFAULT_CARGO_RATES,
    buyerAliasesMap: buildBuyerAliasesMap([]),
    settings: DEFAULT_SETTINGS,
  });
}

async function main() {
  await fs.mkdir(tmpDir, { recursive: true });

  const julyReport = buildJuly2026SampleDataset();
  const julyBuf = await generateMonthlyExcelBuffer(julyReport);
  const julyOut = path.join(tmpDir, 'Sample_Rekap_07_2026.xlsx');
  await fs.writeFile(julyOut, julyBuf);
  console.log('Generated:', julyOut);

  const novReport = buildNovember2026SampleDataset();
  const novBuf = await generateMonthlyExcelBuffer(novReport);
  const novOut = path.join(tmpDir, 'Sample_Rekap_11_2026.xlsx');
  await fs.writeFile(novOut, novBuf);
  console.log('Generated:', novOut);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
