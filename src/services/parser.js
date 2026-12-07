import { INDONESIAN_MONTHS, OP_LABEL_ALIASES } from '../config/defaults.js';

const DEFAULT_FISH_SIZE = '3/4';

function isNumericToken(token) {
  return /^\d+(?:[.,]\d+)?$/.test(String(token || '').trim());
}

export function parseDateDDMMYYYY(str) {
  const match = String(str || '')
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    year < 2000 ||
    year > 2100
  ) {
    return null;
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    isoDate: `${year}-${mm}-${dd}`,
    periodMonth: `${year}-${mm}`,
    day,
    month,
    year,
    displayDate: `${dd}/${mm}/${year}`,
  };
}

export function parseMonthMMYYYY(str) {
  const match = String(str || '')
    .trim()
    .match(/^(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!match) return null;

  const month = Number(match[1]);
  const year = match[2].length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2100) {
    return null;
  }

  const mm = String(month).padStart(2, '0');
  return {
    periodMonth: `${year}-${mm}`,
    month,
    year,
    label: `${INDONESIAN_MONTHS[month - 1]} ${year}`,
    displayMonth: `${mm}/${year}`,
  };
}

/**
 * Numbers < 1000 are scaled by 1000 (fish qty, operational costs, production amounts).
 */
export function normalizeAmount(token) {
  const raw = String(token || '')
    .trim()
    .replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(raw)) {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  const scaled = num < 1000 ? Math.round(num * 1000) : Math.round(num);
  return scaled > 0 ? scaled : null;
}

export function parseStrictPositiveInt(token) {
  const raw = String(token || '').trim();
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

export function parseStrictNonNegativeInt(token) {
  const raw = String(token || '').trim();
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num < 0) {
    return null;
  }
  return num;
}

export function normalizeFishType(token) {
  const clean = String(token || '').trim();
  if (!clean) return 'Patin';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

export function normalizeOpLabel(rawLabel) {
  const clean = String(rawLabel || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!clean) return '';
  const alias = OP_LABEL_ALIASES[clean.toLowerCase()];
  if (alias) return alias;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function buildModalCostsMap(rows) {
  const map = new Map();
  for (const r of rows) {
    const key = `${String(r.fish_type).trim().toLowerCase()}|${String(r.fish_size).trim().toLowerCase()}`;
    map.set(key, Number(r.modal_price));
  }
  return map;
}

export function buildCargoRatesMap(rows) {
  const map = new Map();
  for (const r of rows) {
    const code = String(r.cargo_code).trim().toUpperCase();
    map.set(code, {
      cargo_code: code,
      city_name: String(r.city_name || code).trim(),
      rate_per_box: Number(r.rate_per_box),
    });
  }
  return map;
}

export function formatCanonicalDailyText({ displayDate, salesItems, operationalCosts }) {
  const lines = [displayDate];

  for (const item of salesItems) {
    const fishType = normalizeFishType(item.fish_type);
    const fishSize = item.fish_size || DEFAULT_FISH_SIZE;
    if (item.is_cargo) {
      lines.push(
        `${item.destination} ${item.box_count} ${item.buyer_name} ${fishSize} ${item.qty} ${item.unit_price} ${fishType}`
      );
    } else {
      lines.push(
        `${item.destination} ${item.buyer_name} ${fishSize} ${item.qty} ${item.unit_price} ${fishType}`
      );
    }
  }

  if (operationalCosts && operationalCosts.length > 0) {
    lines.push('');
    for (const op of operationalCosts) {
      lines.push(`${normalizeOpLabel(op.label)} ${op.qty} ${op.unit_cost}`);
    }
  }

  return lines.join('\n');
}

export function formatCanonicalProductionText({ displayMonth, items }) {
  const lines = [`/produksi ${displayMonth}`];
  for (const item of items) {
    lines.push(`${item.source_name} ${item.amount}`);
  }
  return lines.join('\n');
}

function parseSalesTail(tailTokens, lineNumber, modalCostsMap, errors) {
  const remaining = [...tailTokens];
  let fishType = 'Patin';

  if (remaining.length >= 2 && !isNumericToken(remaining[remaining.length - 1])) {
    fishType = normalizeFishType(remaining.pop());
  }

  let fishSize;
  let qtyToken;
  let priceToken;

  if (remaining.length === 2) {
    fishSize = DEFAULT_FISH_SIZE;
    [qtyToken, priceToken] = remaining;
  } else if (remaining.length === 3) {
    [fishSize, qtyToken, priceToken] = remaining;
  } else {
    return { ok: false };
  }

  const qty = normalizeAmount(qtyToken);
  if (!qty) {
    errors.push(`Baris ${lineNumber}: Jumlah ikan "${qtyToken}" tidak valid.`);
    return { ok: true, invalidField: true };
  }

  const unitPrice = parseStrictPositiveInt(priceToken);
  if (!unitPrice) {
    errors.push(
      `Baris ${lineNumber}: Harga satuan "${priceToken}" harus bilangan bulat positif (tanpa singkatan ribuan).`
    );
    return { ok: true, invalidField: true };
  }

  const modalKey = `${fishType.toLowerCase()}|${fishSize.toLowerCase()}`;
  const modalUnitPrice = modalCostsMap.get(modalKey);
  if (modalUnitPrice === undefined) {
    errors.push(
      `Baris ${lineNumber}: Harga modal untuk ${fishType} ukuran ${fishSize} belum diatur. Atur dulu via /modal ${fishType} ${fishSize} <HARGA>.`
    );
    return { ok: true, invalidField: true };
  }

  return {
    ok: true,
    invalidField: false,
    fishSize,
    fishType,
    qty,
    unitPrice,
    modalUnitPrice,
  };
}

export function parseDailyMessage(rawText, { cargoRatesMap, modalCostsMap }) {
  const normalizedText = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .trim();
  const lines = normalizedText.split('\n');
  const errors = [];

  if (lines.length < 2) {
    return {
      ok: false,
      errors: [
        'Format tidak lengkap. Baris 1 harus tanggal (misal 7/12/26 atau 07/12/2026) diikuti minimal 1 baris penjualan.',
      ],
    };
  }

  const parsedDate = parseDateDDMMYYYY(lines[0]);
  if (!parsedDate) {
    return {
      ok: false,
      errors: [
        'Baris 1: Tanggal tidak valid. Gunakan format D/M/YY atau DD/MM/YYYY (contoh: 7/12/26 atau 19/11/2026).',
      ],
    };
  }

  const blocks = [];
  let currentBlock = [];
  for (let i = 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    const lineNumber = i + 1;
    if (trimmed === '') {
      if (currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
    } else {
      currentBlock.push({ lineNumber, text: trimmed });
    }
  }
  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  if (blocks.length === 0) {
    return {
      ok: false,
      errors: ['Tidak ada baris penjualan di bawah tanggal.'],
    };
  }

  if (blocks.length > 2) {
    return {
      ok: false,
      errors: [
        'Terlalu banyak blok terpisah baris kosong. Gunakan maksimal 2 blok: Blok Penjualan, 1 baris kosong, lalu Blok Biaya Operasional.',
      ],
    };
  }

  const salesLines = blocks[0];
  const opLines = blocks[1] || [];

  const salesItems = [];
  for (const { lineNumber, text } of salesLines) {
    const tokens = text.split(/\s+/);
    const firstUpper = tokens[0].toUpperCase();
    const cargoInfo = cargoRatesMap.get(firstUpper);

    if (cargoInfo) {
      if (tokens.length < 5 || tokens.length > 7) {
        errors.push(
          `Baris ${lineNumber}: Format kargo harus 5-7 kata: <KODE_KARGO> <JML_BOX> <PEMBELI> [UKURAN] <JML_IKAN> <HARGA_SATUAN> [JENIS_IKAN].`
        );
        continue;
      }

      const boxCount = parseStrictPositiveInt(tokens[1]);
      if (!boxCount) {
        errors.push(
          `Baris ${lineNumber}: Jumlah box "${tokens[1]}" harus bilangan bulat positif.`
        );
        continue;
      }

      const buyerName = tokens[2];
      const tailResult = parseSalesTail(tokens.slice(3), lineNumber, modalCostsMap, errors);
      if (!tailResult.ok) {
        errors.push(
          `Baris ${lineNumber}: Format kargo harus: <KODE_KARGO> <JML_BOX> <PEMBELI> [UKURAN] <JML_IKAN> <HARGA_SATUAN> [JENIS_IKAN].`
        );
        continue;
      }
      if (tailResult.invalidField) continue;

      salesItems.push({
        destination: cargoInfo.cargo_code,
        destination_city: cargoInfo.city_name || cargoInfo.cargo_code,
        is_cargo: true,
        box_count: boxCount,
        cargo_rate: cargoInfo.rate_per_box,
        buyer_name: buyerName,
        fish_size: tailResult.fishSize,
        fish_type: tailResult.fishType,
        qty: tailResult.qty,
        unit_price: tailResult.unitPrice,
        modal_unit_price: tailResult.modalUnitPrice,
      });
    } else {
      if (tokens.length < 4 || tokens.length > 6) {
        errors.push(
          `Baris ${lineNumber}: Format non-kargo harus 4-6 kata: <TUJUAN> <PEMBELI> [UKURAN] <JML_IKAN> <HARGA_SATUAN> [JENIS_IKAN] (atau pastikan kode kargo "${tokens[0]}" terdaftar di /tarif).`
        );
        continue;
      }

      const destination = tokens[0];
      const buyerName = tokens[1];
      const tailResult = parseSalesTail(tokens.slice(2), lineNumber, modalCostsMap, errors);
      if (!tailResult.ok) {
        errors.push(
          `Baris ${lineNumber}: Format non-kargo harus: <TUJUAN> <PEMBELI> [UKURAN] <JML_IKAN> <HARGA_SATUAN> [JENIS_IKAN].`
        );
        continue;
      }
      if (tailResult.invalidField) continue;

      salesItems.push({
        destination,
        destination_city: destination,
        is_cargo: false,
        box_count: 0,
        cargo_rate: 0,
        buyer_name: buyerName,
        fish_size: tailResult.fishSize,
        fish_type: tailResult.fishType,
        qty: tailResult.qty,
        unit_price: tailResult.unitPrice,
        modal_unit_price: tailResult.modalUnitPrice,
      });
    }
  }

  const operationalCosts = [];
  for (const { lineNumber, text } of opLines) {
    const tokens = text.split(/\s+/);
    if (tokens.length < 2) {
      errors.push(
        `Baris ${lineNumber}: Format biaya operasional harus: <LABEL> <NOMINAL> atau <LABEL> <QTY> <NOMINAL>.`
      );
      continue;
    }

    const unitCost = normalizeAmount(tokens[tokens.length - 1]);
    if (!unitCost) {
      errors.push(
        `Baris ${lineNumber}: Nominal biaya "${tokens[tokens.length - 1]}" tidak valid.`
      );
      continue;
    }

    let qty = 1;
    let labelTokens;
    const prevToken = tokens.length >= 3 ? tokens[tokens.length - 2] : null;
    const maybeQty = prevToken !== null ? parseStrictPositiveInt(prevToken) : null;

    if (maybeQty !== null) {
      qty = maybeQty;
      labelTokens = tokens.slice(0, -2);
    } else {
      labelTokens = tokens.slice(0, -1);
    }

    if (labelTokens.length === 0 || labelTokens.some((tok) => isNumericToken(tok))) {
      errors.push(
        `Baris ${lineNumber}: Format biaya operasional harus: <LABEL> <NOMINAL> atau <LABEL> <QTY> <NOMINAL>.`
      );
      continue;
    }

    const label = normalizeOpLabel(labelTokens.join(' '));
    operationalCosts.push({
      label,
      qty,
      unit_cost: unitCost,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const canonicalRawText = formatCanonicalDailyText({
    displayDate: parsedDate.displayDate,
    salesItems,
    operationalCosts,
  });

  return {
    ok: true,
    data: {
      date: parsedDate,
      rawText: canonicalRawText,
      salesItems,
      operationalCosts,
    },
  };
}

export function parseProductionMessage(rawText) {
  const normalizedText = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .trim();
  const lines = normalizedText.split('\n').map((l) => l.trim());
  const errors = [];

  if (lines.length < 2) {
    return {
      ok: false,
      errors: [
        'Format produksi tidak lengkap. Contoh:\n/produksi 11/26\nAde 3500000\nInu 5900000',
      ],
    };
  }

  const headerTokens = lines[0].split(/\s+/);
  let monthToken = null;
  if (
    headerTokens.length === 2 &&
    /^\/produksi(?:@\w+)?$/i.test(headerTokens[0])
  ) {
    monthToken = headerTokens[1];
  } else if (headerTokens.length === 1) {
    monthToken = headerTokens[0];
  }

  const parsedMonth = parseMonthMMYYYY(monthToken);
  if (!parsedMonth) {
    return {
      ok: false,
      errors: [
        'Baris 1: Format bulan tidak valid. Gunakan /produksi M/YY atau MM/YYYY (contoh: /produksi 11/26).',
      ],
    };
  }

  const items = [];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const lineNumber = i + 1;
    if (!line) continue;

    const tokens = line.split(/\s+/);
    if (tokens.length !== 2) {
      errors.push(
        `Baris ${lineNumber}: Format harus 2 kata: <NAMA> <NOMINAL> (contoh: Ade 3500000).`
      );
      continue;
    }

    const sourceName = tokens[0];
    const amount = normalizeAmount(tokens[1]);
    if (!amount) {
      errors.push(`Baris ${lineNumber}: Nominal produksi "${tokens[1]}" tidak valid.`);
      continue;
    }

    items.push({
      source_name: sourceName,
      amount,
    });
  }

  if (items.length === 0 && errors.length === 0) {
    errors.push('Minimal harus ada 1 baris data produksi di bawah bulan.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const canonicalRawText = formatCanonicalProductionText({
    displayMonth: parsedMonth.displayMonth,
    items,
  });

  return {
    ok: true,
    data: {
      month: parsedMonth,
      rawText: canonicalRawText,
      items,
    },
  };
}
