import { DEFAULT_ACUAN_EXTRAS, INDONESIAN_MONTHS } from '../config/defaults.js';
import { normalizeOpLabel } from './parser.js';

export function computeDailyCargoSummary(salesItems, settings) {
  const cargoItems = salesItems.filter((item) => item.is_cargo);
  const hasCargo = cargoItems.length > 0;

  if (!hasCargo) {
    return {
      has_cargo: false,
      pickup_fee: 0,
      quarantine_count: 0,
      quarantine_unit_fee: 0,
    };
  }

  const boxesByBuyer = new Map();
  for (const item of cargoItems) {
    const key = String(item.buyer_name).trim().toLowerCase();
    boxesByBuyer.set(key, (boxesByBuyer.get(key) || 0) + Number(item.box_count));
  }

  let quarantineCount = 0;
  for (const totalBoxes of boxesByBuyer.values()) {
    quarantineCount += Math.ceil(totalBoxes / 10);
  }

  return {
    has_cargo: true,
    pickup_fee: Number(settings.pickup_fee),
    quarantine_count: quarantineCount,
    quarantine_unit_fee: Number(settings.quarantine_fee),
  };
}

export function buildBuyerAliasesMap(rows) {
  const map = new Map();
  for (const row of rows) {
    map.set(String(row.short_name).trim().toLowerCase(), String(row.display_name).trim());
  }
  return map;
}

export function formatPeriodMonthInfo(periodMonth) {
  const [yStr, mStr] = periodMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  return {
    periodMonth,
    year,
    month,
    label: `${INDONESIAN_MONTHS[month - 1]} ${year}`,
    displayMonth: `${mStr}/${yStr}`,
  };
}

export function buildMonthlyReportData({
  periodMonth,
  batches,
  productionItems,
  cargoRates,
  buyerAliasesMap = new Map(),
  settings,
}) {
  const monthInfo = formatPeriodMonthInfo(periodMonth);
  const tradeRows = [];
  const operationalRows = [];

  const fishTypesOrder = [];
  const fishTypesSet = new Set();
  const salesByFishType = new Map();
  const modalByFishType = new Map();

  for (const batch of batches) {
    // Group per (fish_type, fish_size) preserving order of appearance so each D row precedes its K rows
    const groupOrder = [];
    const groups = new Map();

    for (const item of batch.salesItems) {
      const fishType = item.fish_type || 'Patin';
      const fishSize = item.fish_size || '3/4';
      if (!fishTypesSet.has(fishType)) {
        fishTypesSet.add(fishType);
        fishTypesOrder.push(fishType);
      }

      const key = `${fishType.toLowerCase()}|${fishSize.toLowerCase()}`;
      if (!groups.has(key)) {
        groups.set(key, {
          fish_type: fishType,
          fish_size: fishSize,
          modal_unit_price: Number(item.modal_unit_price),
          items: [],
        });
        groupOrder.push(key);
      }
      groups.get(key).items.push(item);
    }

    for (const key of groupOrder) {
      const grp = groups.get(key);
      const groupQty = grp.items.reduce((sum, it) => sum + Number(it.qty), 0);
      const debitTotal = groupQty * grp.modal_unit_price;

      tradeRows.push({
        sale_date: batch.sale_date,
        kode: 'D',
        keterangan: `Ikan ${grp.fish_type}`,
        jumlah: groupQty,
        hargaSatuan: grp.modal_unit_price,
        kredit: 0,
        debit: debitTotal,
        fishType: grp.fish_type,
      });

      modalByFishType.set(
        grp.fish_type,
        (modalByFishType.get(grp.fish_type) || 0) + debitTotal
      );

      for (const item of grp.items) {
        const buyerKey = String(item.buyer_name).trim().toLowerCase();
        const buyerDisplay = buyerAliasesMap.get(buyerKey) || item.buyer_name;
        const cityDisplay = item.destination_city || item.destination;
        const kreditTotal = Number(item.qty) * Number(item.unit_price);

        tradeRows.push({
          sale_date: batch.sale_date,
          kode: 'K',
          keterangan: `Ikan ${grp.fish_type} (${buyerDisplay} / ${cityDisplay})`,
          jumlah: Number(item.qty),
          hargaSatuan: Number(item.unit_price),
          kredit: kreditTotal,
          debit: 0,
          fishType: grp.fish_type,
        });

        salesByFishType.set(
          grp.fish_type,
          (salesByFishType.get(grp.fish_type) || 0) + kreditTotal
        );
      }
    }

    if (batch.has_cargo && Number(batch.pickup_fee) > 0) {
      operationalRows.push({
        sale_date: batch.sale_date,
        keterangan: 'Jemputan Kargo',
        jumlah: 1,
        hargaSatuan: Number(batch.pickup_fee),
        total: Number(batch.pickup_fee),
      });
    }

    for (const item of batch.salesItems) {
      if (item.is_cargo && Number(item.box_count) > 0) {
        const rate = Number(item.cargo_rate);
        const qty = Number(item.box_count);
        operationalRows.push({
          sale_date: batch.sale_date,
          keterangan: `Kargo ${item.destination}`,
          jumlah: qty,
          hargaSatuan: rate,
          total: qty * rate,
        });
      }
    }

    if (Number(batch.quarantine_count) > 0 && Number(batch.quarantine_unit_fee) > 0) {
      const qCount = Number(batch.quarantine_count);
      const qFee = Number(batch.quarantine_unit_fee);
      operationalRows.push({
        sale_date: batch.sale_date,
        keterangan: 'Karantina',
        jumlah: qCount,
        hargaSatuan: qFee,
        total: qCount * qFee,
      });
    }

    for (const op of batch.operationalCosts) {
      const label = normalizeOpLabel(op.label);
      const qty = Number(op.qty);
      const unitCost = Number(op.unit_cost);
      operationalRows.push({
        sale_date: batch.sale_date,
        keterangan: label,
        jumlah: qty,
        hargaSatuan: unitCost,
        total: qty * unitCost,
      });
    }
  }

  if (fishTypesOrder.length === 0) {
    fishTypesOrder.push('Patin');
  }

  const acuanRows = [];
  for (const rate of cargoRates) {
    acuanRows.push({
      nama: `Kargo ${rate.cargo_code}`,
      harga: Number(rate.rate_per_box),
      kota: rate.city_name || rate.cargo_code,
    });
  }
  acuanRows.push({
    nama: 'Karantina',
    harga: Number(settings.quarantine_fee),
    kota: '-',
  });
  acuanRows.push({
    nama: 'Jemputan Kargo',
    harga: Number(settings.pickup_fee),
    kota: '-',
  });
  for (const extra of DEFAULT_ACUAN_EXTRAS) {
    acuanRows.push({
      nama: extra.name,
      harga: Number(extra.price),
      kota: '-',
    });
  }

  const acuanPriceMap = new Map();
  for (const row of acuanRows) {
    acuanPriceMap.set(row.nama, row.harga);
  }

  const opCategoryTotals = new Map();
  for (const row of operationalRows) {
    const category = /^Kargo\b/i.test(row.keterangan) ? 'Kargo' : row.keterangan;
    opCategoryTotals.set(category, (opCategoryTotals.get(category) || 0) + row.total);
  }

  const preferredOrder = [
    'Bis',
    'Jemputan Kargo',
    'Karantina',
    'Kargo',
    'Konsumsi',
    'Ongkir',
    'Mobil',
    'Tenaga Kerja',
  ];
  const orderedCategories = [];
  for (const cat of preferredOrder) {
    if (opCategoryTotals.has(cat)) {
      orderedCategories.push(cat);
    }
  }
  for (const cat of Array.from(opCategoryTotals.keys()).sort()) {
    if (!orderedCategories.includes(cat)) {
      orderedCategories.push(cat);
    }
  }

  const operationalCategories = orderedCategories.map((cat) => ({
    label: cat,
    criteria: cat === 'Kargo' ? 'Kargo*' : cat,
    total: opCategoryTotals.get(cat),
  }));

  const adminSalary = Number(settings.admin_salary || 0);

  const salesByFish = fishTypesOrder.map((ft) => ({
    fishType: ft,
    label: `Ikan ${ft}`,
    total: salesByFishType.get(ft) || 0,
  }));

  const modalByFish = fishTypesOrder.map((ft) => ({
    fishType: ft,
    label: `Ikan ${ft}`,
    total: modalByFishType.get(ft) || 0,
  }));

  const totalPenjualan = salesByFish.reduce((s, r) => s + r.total, 0);
  const totalModal = modalByFish.reduce((s, r) => s + r.total, 0);
  const totalOpRows = operationalRows.reduce((s, r) => s + r.total, 0);
  const totalBiayaOperasional = totalOpRows + adminSalary;
  const totalBiaya = totalModal + totalBiayaOperasional;
  const labaPenjualan = totalPenjualan - totalBiaya;

  const prodRows = productionItems.map((it) => ({
    sourceName: it.source_name,
    label: `Produksi ${it.source_name}`,
    amount: Number(it.amount),
  }));
  const totalProduksi = prodRows.reduce((s, r) => s + r.amount, 0);
  const labaAkhir = labaPenjualan + totalProduksi;

  const totalFishQty = tradeRows
    .filter((r) => r.kode === 'D')
    .reduce((s, r) => s + r.jumlah, 0);

  const totalJualBeliOutflow = totalModal + totalOpRows;
  const saldoAkhirJualBeli = totalPenjualan - totalJualBeliOutflow;

  return {
    monthInfo,
    tradeRows,
    operationalRows,
    acuanRows,
    acuanPriceMap,
    summary: {
      totalFishQty,
      totalPenjualan,
      totalModal,
      totalOpRows,
      adminSalary,
      totalBiayaOperasional,
      totalBiaya,
      labaPenjualan,
      totalProduksi,
      labaAkhir,
      totalJualBeliOutflow,
      saldoAkhirJualBeli,
    },
    laporan: {
      salesByFish,
      modalByFish,
      operationalCategories,
      adminSalary,
      productionRows: prodRows,
    },
  };
}
