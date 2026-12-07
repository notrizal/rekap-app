import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CARGO_RATES, DEFAULT_MODAL_COSTS } from '../src/config/defaults.js';
import {
  buildCargoRatesMap,
  buildModalCostsMap,
  formatCanonicalDailyText,
  normalizeAmount,
  parseDailyMessage,
  parseDateDDMMYYYY,
  parseMonthMMYYYY,
  parseProductionMessage,
} from '../src/services/parser.js';

const cargoRatesMap = buildCargoRatesMap(DEFAULT_CARGO_RATES);
const modalCostsMap = buildModalCostsMap([
  ...DEFAULT_MODAL_COSTS,
  { fish_type: 'Patin', fish_size: '2/3', modal_price: 55 },
  { fish_type: 'Gurame', fish_size: '1/2', modal_price: 350 },
]);

test('normalizeAmount converts < 1000 by x1000 and keeps >= 1000 intact', () => {
  assert.equal(normalizeAmount('12'), 12000);
  assert.equal(normalizeAmount('12.5'), 12500);
  assert.equal(normalizeAmount('12,5'), 12500);
  assert.equal(normalizeAmount('350'), 350000);
  assert.equal(normalizeAmount('12000'), 12000);
  assert.equal(normalizeAmount('3500000'), 3500000);
  assert.equal(normalizeAmount('0'), null);
  assert.equal(normalizeAmount('-5'), null);
  assert.equal(normalizeAmount('abc'), null);
});

test('parseDateDDMMYYYY and parseMonthMMYYYY support 1-2 digit day/month and 2 or 4 digit year', () => {
  assert.deepEqual(parseDateDDMMYYYY('19/11/2026'), {
    isoDate: '2026-11-19',
    periodMonth: '2026-11',
    day: 19,
    month: 11,
    year: 2026,
    displayDate: '19/11/2026',
  });
  assert.deepEqual(parseDateDDMMYYYY('7/12/26'), {
    isoDate: '2026-12-07',
    periodMonth: '2026-12',
    day: 7,
    month: 12,
    year: 2026,
    displayDate: '07/12/2026',
  });
  assert.deepEqual(parseDateDDMMYYYY('3/7/2026'), {
    isoDate: '2026-07-03',
    periodMonth: '2026-07',
    day: 3,
    month: 7,
    year: 2026,
    displayDate: '03/07/2026',
  });
  assert.equal(parseDateDDMMYYYY('31/2/26'), null);
  assert.equal(parseDateDDMMYYYY('7/12/202'), null);
  assert.equal(parseDateDDMMYYYY('2026-11-19'), null);

  assert.deepEqual(parseMonthMMYYYY('11/2026'), {
    periodMonth: '2026-11',
    month: 11,
    year: 2026,
    label: 'November 2026',
    displayMonth: '11/2026',
  });
  assert.deepEqual(parseMonthMMYYYY('7/26'), {
    periodMonth: '2026-07',
    month: 7,
    year: 2026,
    label: 'Juli 2026',
    displayMonth: '07/2026',
  });
  assert.equal(parseMonthMMYYYY('13/26'), null);
  assert.equal(parseMonthMMYYYY('7/202'), null);
});

test('parseDailyMessage parses cargo & non-cargo, default Patin, and unit prices without x1000', () => {
  const cargoInput = `19/11/2026
BDJ 8 Iwan 3/4 128 160
PKN 10 Laduni 3/4 160 175
BTH 1 Hendarto 3/4 12 175
BTH 1 Hendarto 3/4 5 400 Gurame

TK 5 350
K 200`;

  const res = parseDailyMessage(cargoInput, { cargoRatesMap, modalCostsMap });
  assert.equal(res.ok, true);
  assert.equal(res.data.salesItems.length, 4);

  assert.equal(res.data.salesItems[0].is_cargo, true);
  assert.equal(res.data.salesItems[0].destination, 'BDJ');
  assert.equal(res.data.salesItems[0].destination_city, 'Banjarmasin');
  assert.equal(res.data.salesItems[0].box_count, 8);
  assert.equal(res.data.salesItems[0].qty, 128000);
  assert.equal(res.data.salesItems[0].unit_price, 160);
  assert.equal(res.data.salesItems[0].fish_size, '3/4');
  assert.equal(res.data.salesItems[0].fish_type, 'Patin');
  assert.equal(res.data.salesItems[0].modal_unit_price, 65);

  assert.equal(res.data.salesItems[3].fish_type, 'Gurame');
  assert.equal(res.data.salesItems[3].fish_size, '3/4');
  assert.equal(res.data.salesItems[3].qty, 5000);
  assert.equal(res.data.salesItems[3].unit_price, 400);
  assert.equal(res.data.salesItems[3].modal_unit_price, 400);

  assert.deepEqual(res.data.operationalCosts, [
    { label: 'Tenaga Kerja', qty: 5, unit_cost: 350000 },
    { label: 'Konsumsi', qty: 1, unit_cost: 200000 },
  ]);

  const nonCargoInput = `30/11/2026
Jatiluhur Umar 3/4 150 100
Tulungagung Imam 3/4 50 95

Bis 200
Mobil 100`;

  const res2 = parseDailyMessage(nonCargoInput, { cargoRatesMap, modalCostsMap });
  assert.equal(res2.ok, true);
  assert.equal(res2.data.salesItems[0].is_cargo, false);
  assert.equal(res2.data.salesItems[0].destination, 'Jatiluhur');
  assert.equal(res2.data.salesItems[0].destination_city, 'Jatiluhur');
  assert.equal(res2.data.salesItems[0].qty, 150000);
  assert.equal(res2.data.salesItems[0].unit_price, 100);
});

test('parseDailyMessage supports shorthand dates, omitted 3/4 size, custom sizes, and explicit canonical round-trip', () => {
  const shortInput = `7/12/26
BDJ 8 Iwan 128 160
BTH 1 Hendarto 5 400 Gurame
BDJ 2 Iwan 2/3 32 150
Jatiluhur Umar 150 100
Tulungagung Imam 1/2 20 800 Gurame

TK 5 350
K 200`;

  const res = parseDailyMessage(shortInput, { cargoRatesMap, modalCostsMap });
  assert.equal(res.ok, true);
  assert.equal(res.data.date.displayDate, '07/12/2026');
  assert.equal(res.data.date.isoDate, '2026-12-07');

  assert.equal(res.data.salesItems[0].fish_size, '3/4');
  assert.equal(res.data.salesItems[0].fish_type, 'Patin');
  assert.equal(res.data.salesItems[0].modal_unit_price, 65);

  assert.equal(res.data.salesItems[1].fish_size, '3/4');
  assert.equal(res.data.salesItems[1].fish_type, 'Gurame');
  assert.equal(res.data.salesItems[1].modal_unit_price, 400);

  assert.equal(res.data.salesItems[2].fish_size, '2/3');
  assert.equal(res.data.salesItems[2].modal_unit_price, 55);
  assert.equal(res.data.salesItems[3].fish_size, '3/4');
  assert.equal(res.data.salesItems[4].fish_size, '1/2');
  assert.equal(res.data.salesItems[4].fish_type, 'Gurame');
  assert.equal(res.data.salesItems[4].modal_unit_price, 350);

  const expectedCanonical = `07/12/2026
BDJ 8 Iwan 3/4 128000 160 Patin
BTH 1 Hendarto 3/4 5000 400 Gurame
BDJ 2 Iwan 2/3 32000 150 Patin
Jatiluhur Umar 3/4 150000 100 Patin
Tulungagung Imam 1/2 20000 800 Gurame

Tenaga Kerja 5 350000
Konsumsi 1 200000`;

  assert.equal(res.data.rawText, expectedCanonical);

  const roundTrip = parseDailyMessage(res.data.rawText, { cargoRatesMap, modalCostsMap });
  assert.equal(roundTrip.ok, true);
  assert.deepEqual(roundTrip.data.salesItems, res.data.salesItems);
  assert.deepEqual(roundTrip.data.operationalCosts, res.data.operationalCosts);

  const noOpsCanonical = formatCanonicalDailyText({
    displayDate: '07/12/2026',
    salesItems: [res.data.salesItems[0]],
    operationalCosts: [],
  });
  assert.equal(noOpsCanonical, '07/12/2026\nBDJ 8 Iwan 3/4 128000 160 Patin');
});

test('parseDailyMessage rejects invalid operational labels and missing modal costs all-or-nothing', () => {
  const badInput = `19/11/2026
BDJ 8 Iwan 3/4 128 160
Jatiluhur Umar 5/6 100 120 Lele

100 200
TK 5 10 350`;

  const res = parseDailyMessage(badInput, { cargoRatesMap, modalCostsMap });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('Baris 3') && e.includes('/modal Lele 5/6')));
  assert.ok(res.errors.some((e) => e.includes('Baris 5')));
  assert.ok(res.errors.some((e) => e.includes('Baris 6')));
});

test('parseProductionMessage validates shorthand and standard monthly production input', () => {
  const okRes = parseProductionMessage(`/produksi 11/26
Ade 3500000
Inu 5900000
Jabluk 7000`);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data.month.periodMonth, '2026-11');
  assert.equal(okRes.data.month.displayMonth, '11/2026');
  assert.deepEqual(okRes.data.items, [
    { source_name: 'Ade', amount: 3500000 },
    { source_name: 'Inu', amount: 5900000 },
    { source_name: 'Jabluk', amount: 7000 },
  ]);
  assert.equal(
    okRes.data.rawText,
    `/produksi 11/2026\nAde 3500000\nInu 5900000\nJabluk 7000`
  );

  const badRes = parseProductionMessage(`/produksi 13/26\nAde 3500`);
  assert.equal(badRes.ok, false);
});
