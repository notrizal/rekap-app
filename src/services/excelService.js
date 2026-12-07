import ExcelJS from 'exceljs';

const FONT_NAME = 'Calibri';

const NUM_FMT = {
  DATE_HEADER: 'm/d/yy;@',
  DATE_ID: '[$-421]dddd\\,\\ dd\\ mmmm\\ yyyy;@',
  INT: '#,##0',
  RP_UNIT: '[$Rp-421]#,##0;\\-[$Rp-421]#,##0',
  RP_SIMPLE: '"Rp"#,##0',
  RP_ACC: '_-"Rp"* #,##0_-;\\-"Rp"* #,##0_-;_-"Rp"* "-"??_-;_-@_-',
  RP_ACUAN: '_-[$Rp-421]* #,##0_-;\\-[$Rp-421]* #,##0_-;_-[$Rp-421]* "-"_-;_-@_-',
};

const COLORS = {
  BLUE_HEADER: 'FF5B9BD5',
  BLUE_STRIPE: 'FFDDEBF7',
  BLUE_DARK: 'FF3B77AD',
  GREEN_HEADER: 'FF70AD47',
  GREEN_STRIPE: 'FFE2EFDA',
  GREY_HEADER: 'FF404040',
  GREY_STRIPE: 'FFD8D8D8',
  WHITE: 'FFFFFFFF',
  BLACK: 'FF000000',
};

function toUtcDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toMonthStartUtcDate(year, month) {
  return new Date(Date.UTC(year, month - 1, 1));
}

function solidFill(argb) {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

function fontStyle({ bold = false, color = COLORS.BLACK, size = 11 } = {}) {
  return {
    name: FONT_NAME,
    size,
    bold,
    color: { argb: color },
  };
}

function applyRowFill(row, startCol, endCol, argb) {
  for (let c = startCol; c <= endCol; c += 1) {
    row.getCell(c).fill = solidFill(argb);
  }
}

export async function generateMonthlyExcelBuffer(reportData) {
  const { monthInfo, tradeRows, operationalRows, acuanRows, acuanPriceMap, summary, laporan } =
    reportData;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Rekap Ikan Bot';
  workbook.created = new Date();
  workbook.views = [
    {
      x: 0,
      y: 0,
      width: 10000,
      height: 20000,
      firstSheet: 0,
      activeTab: 2, // 'Laporan'
      visibility: 'visible',
    },
  ];

  const wsJualBeli = workbook.addWorksheet('Tabel Jual Beli', {
    views: [{ zoomScale: 85 }],
  });
  const wsOps = workbook.addWorksheet('Operasional & Pengiriman', {
    views: [{ zoomScale: 100 }],
  });
  const wsLaporan = workbook.addWorksheet('Laporan', {
    views: [{ zoomScale: 100 }],
  });
  const wsAcuan = workbook.addWorksheet('Acuan Harga', {
    views: [{ zoomScale: 100 }],
  });

  // Populate 'Acuan Harga' first so VLOOKUP range rows are known
  wsAcuan.columns = [
    { width: 4 },
    { width: 22 },
    { width: 18 },
    { width: 20 },
  ];

  const acuanHeader = wsAcuan.getRow(2);
  acuanHeader.values = [null, 'Nama', 'Harga', 'Kota'];
  for (let c = 2; c <= 4; c += 1) {
    const cell = acuanHeader.getCell(c);
    cell.font = fontStyle({ bold: true, color: COLORS.WHITE });
    cell.fill = solidFill(COLORS.GREY_HEADER);
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin' },
      bottom: { style: 'thin' },
      left: { style: 'thin' },
      right: { style: 'thin' },
    };
  }
  acuanHeader.height = 20;

  const acuanStartRow = 3;
  const acuanRowByName = new Map();
  acuanRows.forEach((item, idx) => {
    const rowIdx = acuanStartRow + idx;
    acuanRowByName.set(item.nama, rowIdx);

    const row = wsAcuan.getRow(rowIdx);
    row.getCell(2).value = item.nama;
    row.getCell(3).value = item.harga;
    row.getCell(4).value = item.kota;

    const isStriped = idx % 2 === 0;
    const rowFill = isStriped ? solidFill(COLORS.GREY_STRIPE) : null;

    row.getCell(2).font = fontStyle();
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(3).font = fontStyle();
    row.getCell(3).numFmt = NUM_FMT.RP_ACUAN;
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(4).font = fontStyle();
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

    for (let c = 2; c <= 4; c += 1) {
      const cell = row.getCell(c);
      if (rowFill) cell.fill = rowFill;
      cell.border = {
        top: { style: 'thin' },
        bottom: { style: 'thin' },
        left: { style: 'thin' },
        right: { style: 'thin' },
      };
    }
  });
  const acuanEndRow = Math.max(acuanStartRow, acuanStartRow + acuanRows.length - 1);

  wsOps.columns = [
    { width: 4 },
    { width: 8.5 },
    { width: 24 },
    { width: 22 },
    { width: 12 },
    { width: 17 },
    { width: 20 },
  ];

  const opsMonthCell = wsOps.getCell('C1');
  opsMonthCell.value = toMonthStartUtcDate(monthInfo.year, monthInfo.month);
  opsMonthCell.numFmt = NUM_FMT.DATE_HEADER;
  opsMonthCell.font = fontStyle();

  wsOps.mergeCells('B2:G2');
  const opsTitleCell = wsOps.getCell('B2');
  opsTitleCell.value = 'Tabel Biaya Operasional & Pengiriman';
  opsTitleCell.font = fontStyle({ bold: true });
  opsTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 2; c <= 7; c += 1) {
    wsOps.getRow(2).getCell(c).border = { bottom: { style: 'medium' } };
  }

  const opsHeader = wsOps.getRow(4);
  opsHeader.values = [null, 'No', 'Tanggal', 'Keterangan', 'Jumlah', 'Harga Satuan', 'Total'];
  for (let c = 2; c <= 7; c += 1) {
    const cell = opsHeader.getCell(c);
    cell.font = fontStyle({ bold: true, color: COLORS.WHITE });
    cell.fill = solidFill(COLORS.GREEN_HEADER);
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }
  opsHeader.height = 20;

  const opsStartRow = 5;
  operationalRows.forEach((op, idx) => {
    const rowIdx = opsStartRow + idx;
    const row = wsOps.getRow(rowIdx);

    row.getCell(2).value = idx + 1;
    row.getCell(3).value = toUtcDate(op.sale_date);
    row.getCell(4).value = op.keterangan;
    row.getCell(5).value = op.jumlah;

    const acuanPrice = acuanPriceMap.get(op.keterangan);
    if (acuanPrice !== undefined && acuanPrice > 0 && acuanPrice === op.hargaSatuan) {
      row.getCell(6).value = {
        formula: `VLOOKUP(D${rowIdx},'Acuan Harga'!$B$${acuanStartRow}:$C$${acuanEndRow},2,FALSE)`,
        result: op.hargaSatuan,
      };
    } else {
      row.getCell(6).value = op.hargaSatuan;
    }

    row.getCell(7).value = {
      formula: `F${rowIdx}*E${rowIdx}`,
      result: op.total,
    };

    const isStriped = idx % 2 === 1;
    if (isStriped) {
      applyRowFill(row, 2, 7, COLORS.GREEN_STRIPE);
    }

    row.getCell(2).font = fontStyle();
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(3).font = fontStyle();
    row.getCell(3).numFmt = NUM_FMT.DATE_ID;
    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(4).font = fontStyle();
    row.getCell(4).alignment = { horizontal: 'left', vertical: 'middle' };

    row.getCell(5).font = fontStyle();
    row.getCell(5).numFmt = NUM_FMT.INT;
    row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(6).font = fontStyle();
    row.getCell(6).numFmt = NUM_FMT.RP_SIMPLE;
    row.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };

    row.getCell(7).font = fontStyle();
    row.getCell(7).numFmt = NUM_FMT.RP_SIMPLE;
    row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const opsDataEndRow = opsStartRow + operationalRows.length - 1;
  const opsSubtotalRowIdx = operationalRows.length > 0 ? opsDataEndRow + 1 : opsStartRow;

  wsOps.mergeCells(`B${opsSubtotalRowIdx}:F${opsSubtotalRowIdx}`);
  const opsSubRow = wsOps.getRow(opsSubtotalRowIdx);
  opsSubRow.getCell(2).value = 'SUBTOTAL';
  opsSubRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
  opsSubRow.getCell(2).font = fontStyle({ bold: true, color: COLORS.WHITE });

  opsSubRow.getCell(7).value =
    operationalRows.length > 0
      ? {
          formula: `SUBTOTAL(9,G${opsStartRow}:G${opsDataEndRow})`,
          result: summary.totalOpRows,
        }
      : 0;
  opsSubRow.getCell(7).font = fontStyle({ bold: true, color: COLORS.WHITE });
  opsSubRow.getCell(7).numFmt = NUM_FMT.RP_SIMPLE;
  opsSubRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
  applyRowFill(opsSubRow, 2, 7, COLORS.GREEN_HEADER);

  wsJualBeli.columns = [
    { width: 4 },
    { width: 8.5 },
    { width: 24 },
    { width: 9 },
    { width: 41 },
    { width: 17.5 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];

  const jbMonthCell = wsJualBeli.getCell('C1');
  jbMonthCell.value = toMonthStartUtcDate(monthInfo.year, monthInfo.month);
  jbMonthCell.numFmt = NUM_FMT.DATE_HEADER;
  jbMonthCell.font = fontStyle();

  wsJualBeli.mergeCells('B2:I2');
  const jbTitleCell = wsJualBeli.getCell('B2');
  jbTitleCell.value = 'Tabel Jual Beli Ikan PPIP';
  jbTitleCell.font = fontStyle({ bold: true });
  jbTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 2; c <= 9; c += 1) {
    wsJualBeli.getRow(2).getCell(c).border = { bottom: { style: 'medium' } };
  }

  const jbHeader = wsJualBeli.getRow(4);
  jbHeader.values = [
    null,
    'No',
    'Tanggal',
    'Kode',
    'Keterangan',
    'Jumlah',
    'Harga Satuan',
    'Kredit',
    'Debit',
  ];
  for (let c = 2; c <= 9; c += 1) {
    const cell = jbHeader.getCell(c);
    cell.font = fontStyle({ bold: true, color: COLORS.WHITE });
    cell.fill = solidFill(COLORS.BLUE_HEADER);
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }
  jbHeader.height = 20;

  const jbStartRow = 5;
  tradeRows.forEach((tr, idx) => {
    const rowIdx = jbStartRow + idx;
    const row = wsJualBeli.getRow(rowIdx);

    row.getCell(2).value = idx + 1;
    row.getCell(3).value = toUtcDate(tr.sale_date);
    row.getCell(4).value = tr.kode;
    row.getCell(5).value = tr.keterangan;
    row.getCell(6).value = tr.jumlah;
    row.getCell(7).value = tr.hargaSatuan;
    row.getCell(8).value = {
      formula: `IF(D${rowIdx}="K",G${rowIdx}*F${rowIdx},0)`,
      result: tr.kredit,
    };
    row.getCell(9).value = {
      formula: `IF(D${rowIdx}="D",G${rowIdx}*F${rowIdx},0)`,
      result: tr.debit,
    };

    const isStriped = idx % 2 === 1;
    if (isStriped) {
      applyRowFill(row, 2, 9, COLORS.BLUE_STRIPE);
    }

    row.getCell(2).font = fontStyle();
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(3).font = fontStyle();
    row.getCell(3).numFmt = NUM_FMT.DATE_ID;
    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(4).font = fontStyle();
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(5).font = fontStyle();
    row.getCell(5).alignment = { horizontal: 'left', vertical: 'middle' };

    row.getCell(6).font = fontStyle();
    row.getCell(6).numFmt = NUM_FMT.INT;
    row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(7).font = fontStyle();
    row.getCell(7).numFmt = NUM_FMT.RP_UNIT;
    row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(8).font = fontStyle();
    row.getCell(8).numFmt = NUM_FMT.RP_SIMPLE;
    row.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

    row.getCell(9).font = fontStyle();
    row.getCell(9).numFmt = NUM_FMT.RP_SIMPLE;
    row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
  });

  const jbDataEndRow = jbStartRow + tradeRows.length - 1;
  const jbSubRowIdx = tradeRows.length > 0 ? jbDataEndRow + 1 : jbStartRow;
  const jbTotRowIdx = jbSubRowIdx + 1;
  const jbSaldoRowIdx = jbSubRowIdx + 2;

  wsJualBeli.mergeCells(`B${jbSubRowIdx}:E${jbSubRowIdx}`);
  const jbSubRow = wsJualBeli.getRow(jbSubRowIdx);
  jbSubRow.getCell(2).value = 'SUBTOTAL';
  jbSubRow.getCell(2).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbSubRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

  jbSubRow.getCell(6).value =
    tradeRows.length > 0
      ? {
          formula: `SUMIF(D${jbStartRow}:D${jbDataEndRow},"D",F${jbStartRow}:F${jbDataEndRow})`,
          result: summary.totalFishQty,
        }
      : 0;
  jbSubRow.getCell(6).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbSubRow.getCell(6).numFmt = NUM_FMT.INT;
  jbSubRow.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

  jbSubRow.getCell(8).value =
    tradeRows.length > 0
      ? {
          formula: `SUBTOTAL(9,H${jbStartRow}:H${jbDataEndRow})`,
          result: summary.totalPenjualan,
        }
      : 0;
  jbSubRow.getCell(8).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbSubRow.getCell(8).numFmt = NUM_FMT.RP_SIMPLE;
  jbSubRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

  jbSubRow.getCell(9).value =
    tradeRows.length > 0
      ? {
          formula: `SUBTOTAL(9,I${jbStartRow}:I${jbDataEndRow})`,
          result: summary.totalModal,
        }
      : 0;
  jbSubRow.getCell(9).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbSubRow.getCell(9).numFmt = NUM_FMT.RP_SIMPLE;
  jbSubRow.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
  applyRowFill(jbSubRow, 2, 9, COLORS.BLUE_HEADER);

  wsJualBeli.mergeCells(`B${jbTotRowIdx}:E${jbTotRowIdx}`);
  const jbTotRow = wsJualBeli.getRow(jbTotRowIdx);
  jbTotRow.getCell(2).value = 'TOTAL';
  jbTotRow.getCell(2).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbTotRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

  jbTotRow.getCell(8).value = {
    formula: `H${jbSubRowIdx}`,
    result: summary.totalPenjualan,
  };
  jbTotRow.getCell(8).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbTotRow.getCell(8).numFmt = NUM_FMT.RP_SIMPLE;
  jbTotRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

  jbTotRow.getCell(9).value = {
    formula: `I${jbSubRowIdx}+'Operasional & Pengiriman'!G${opsSubtotalRowIdx}`,
    result: summary.totalJualBeliOutflow,
  };
  jbTotRow.getCell(9).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbTotRow.getCell(9).numFmt = NUM_FMT.RP_SIMPLE;
  jbTotRow.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
  applyRowFill(jbTotRow, 2, 9, COLORS.BLUE_DARK);

  wsJualBeli.mergeCells(`B${jbSaldoRowIdx}:E${jbSaldoRowIdx}`);
  wsJualBeli.mergeCells(`H${jbSaldoRowIdx}:I${jbSaldoRowIdx}`);
  const jbSaldoRow = wsJualBeli.getRow(jbSaldoRowIdx);
  jbSaldoRow.getCell(2).value = 'SALDO AKHIR';
  jbSaldoRow.getCell(2).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbSaldoRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

  jbSaldoRow.getCell(8).value = {
    formula: `H${jbTotRowIdx}-I${jbTotRowIdx}`,
    result: summary.saldoAkhirJualBeli,
  };
  jbSaldoRow.getCell(8).font = fontStyle({ bold: true, color: COLORS.WHITE });
  jbSaldoRow.getCell(8).numFmt = NUM_FMT.RP_SIMPLE;
  jbSaldoRow.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
  applyRowFill(jbSaldoRow, 2, 9, COLORS.GREEN_HEADER);

  wsLaporan.columns = [
    { width: 4 },
    { width: 29 },
    { width: 24 },
    { width: 22 },
  ];

  wsLaporan.mergeCells('B2:D2');
  wsLaporan.getCell('B2').value = 'Pusat Pembenihan Ikan Patin';
  wsLaporan.getCell('B2').font = fontStyle({ bold: true });
  wsLaporan.getCell('B2').alignment = { horizontal: 'center', vertical: 'middle' };

  wsLaporan.mergeCells('B3:D3');
  wsLaporan.getCell('B3').value = 'Laporan Laba Rugi';
  wsLaporan.getCell('B3').font = fontStyle();
  wsLaporan.getCell('B3').alignment = { horizontal: 'center', vertical: 'middle' };

  wsLaporan.mergeCells('B4:D4');
  wsLaporan.getCell('B4').value = monthInfo.label;
  wsLaporan.getCell('B4').font = fontStyle();
  wsLaporan.getCell('B4').alignment = { horizontal: 'center', vertical: 'middle' };

  let r = 6;
  wsLaporan.getCell(`B${r}`).value = 'Pendapatan';
  wsLaporan.getCell(`B${r}`).font = fontStyle({ bold: true });
  r += 1;

  wsLaporan.getCell(`B${r}`).value = 'Penjualan';
  wsLaporan.getCell(`B${r}`).font = fontStyle();
  r += 1;

  const salesStartRow = r;
  for (const item of laporan.salesByFish) {
    wsLaporan.getCell(`B${r}`).value = item.label;
    wsLaporan.getCell(`B${r}`).font = fontStyle();
    if (tradeRows.length > 0) {
      wsLaporan.getCell(`D${r}`).value = {
        formula: `SUMIF('Tabel Jual Beli'!$E$${jbStartRow}:$E$${jbDataEndRow},"${item.label} (*",'Tabel Jual Beli'!$H$${jbStartRow}:$H$${jbDataEndRow})`,
        result: item.total,
      };
    } else {
      wsLaporan.getCell(`D${r}`).value = 0;
    }
    wsLaporan.getCell(`D${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
    r += 1;
  }
  const salesEndRow = r - 1;

  const totalSalesRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Total Penjualan';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).value = {
    formula: `SUM(D${salesStartRow}:D${salesEndRow})`,
    result: summary.totalPenjualan,
  };
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
  r += 1;

  wsLaporan.getCell(`B${r}`).value = 'Biaya Modal';
  wsLaporan.getCell(`B${r}`).font = fontStyle({ bold: true });
  r += 1;

  const modalStartRow = r;
  for (const item of laporan.modalByFish) {
    wsLaporan.getCell(`B${r}`).value = item.label;
    wsLaporan.getCell(`B${r}`).font = fontStyle();
    if (tradeRows.length > 0) {
      wsLaporan.getCell(`D${r}`).value = {
        formula: `SUMIF('Tabel Jual Beli'!$E$${jbStartRow}:$E$${jbDataEndRow},"${item.label}",'Tabel Jual Beli'!$I$${jbStartRow}:$I$${jbDataEndRow})`,
        result: item.total,
      };
    } else {
      wsLaporan.getCell(`D${r}`).value = 0;
    }
    wsLaporan.getCell(`D${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
    r += 1;
  }
  const modalEndRow = r - 1;

  const totalModalRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Total Modal';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).value = {
    formula: `SUM(D${modalStartRow}:D${modalEndRow})`,
    result: summary.totalModal,
  };
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
  r += 2;

  wsLaporan.getCell(`B${r}`).value = 'Biaya Operasional';
  wsLaporan.getCell(`B${r}`).font = fontStyle({ bold: true });
  r += 1;

  const opStartRow = r;
  for (const cat of laporan.operationalCategories) {
    wsLaporan.getCell(`B${r}`).value = cat.label;
    wsLaporan.getCell(`B${r}`).font = fontStyle();
    if (operationalRows.length > 0) {
      wsLaporan.getCell(`D${r}`).value = {
        formula: `SUMIF('Operasional & Pengiriman'!$D$${opsStartRow}:$D$${opsDataEndRow},"${cat.criteria}",'Operasional & Pengiriman'!$G$${opsStartRow}:$G$${opsDataEndRow})`,
        result: cat.total,
      };
    } else {
      wsLaporan.getCell(`D${r}`).value = 0;
    }
    wsLaporan.getCell(`D${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
    r += 1;
  }

  if (laporan.adminSalary > 0) {
    wsLaporan.getCell(`B${r}`).value = 'Gaji Admin';
    wsLaporan.getCell(`B${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).value = laporan.adminSalary;
    wsLaporan.getCell(`D${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
    r += 1;
  }
  const opEndRow = r - 1;

  const totalOpRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Total Biaya Operasional';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  if (opEndRow >= opStartRow) {
    wsLaporan.getCell(`D${r}`).value = {
      formula: `SUM(D${opStartRow}:D${opEndRow})`,
      result: summary.totalBiayaOperasional,
    };
  } else {
    wsLaporan.getCell(`D${r}`).value = 0;
  }
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
  r += 2;

  const totalBiayaRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Total Biaya';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).value = {
    formula: `D${totalModalRow}+D${totalOpRow}`,
    result: summary.totalBiaya,
  };
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
  r += 1;

  const labaPenjualanRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Laba Penjualan';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).value = {
    formula: `D${totalSalesRow}-D${totalBiayaRow}`,
    result: summary.labaPenjualan,
  };
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
  r += 2;

  wsLaporan.getCell(`B${r}`).value = 'Pendapat Lain';
  wsLaporan.getCell(`B${r}`).font = fontStyle({ bold: true });
  r += 1;

  const prodStartRow = r;
  if (laporan.productionRows.length > 0) {
    for (const pRow of laporan.productionRows) {
      wsLaporan.getCell(`B${r}`).value = pRow.label;
      wsLaporan.getCell(`B${r}`).font = fontStyle();
      wsLaporan.getCell(`D${r}`).value = pRow.amount;
      wsLaporan.getCell(`D${r}`).font = fontStyle();
      wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
      r += 1;
    }
  } else {
    wsLaporan.getCell(`B${r}`).value = 'Produksi (-)';
    wsLaporan.getCell(`B${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).value = 0;
    wsLaporan.getCell(`D${r}`).font = fontStyle();
    wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
    r += 1;
  }
  const prodEndRow = r - 1;
  r += 1;

  const totalProdRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Total Produksi';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).value = {
    formula: `SUM(D${prodStartRow}:D${prodEndRow})`,
    result: summary.totalProduksi,
  };
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;
  r += 2;

  const labaAkhirRow = r;
  wsLaporan.getCell(`C${r}`).value = 'Laba Akhir';
  wsLaporan.getCell(`C${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).value = {
    formula: `D${labaPenjualanRow}+D${totalProdRow}`,
    result: summary.labaAkhir,
  };
  wsLaporan.getCell(`D${r}`).font = fontStyle({ bold: true });
  wsLaporan.getCell(`D${r}`).numFmt = NUM_FMT.RP_ACC;

  const boxBottomRow = labaAkhirRow + 1;
  for (let rowIdx = 2; rowIdx <= boxBottomRow; rowIdx += 1) {
    const isTop = rowIdx === 2;
    const isBottom = rowIdx === boxBottomRow;

    const leftCell = wsLaporan.getRow(rowIdx).getCell(2);
    leftCell.border = {
      ...(isTop ? { top: { style: 'thin' } } : {}),
      ...(isBottom ? { bottom: { style: 'thin' } } : {}),
      left: { style: 'thin' },
    };

    const midCell = wsLaporan.getRow(rowIdx).getCell(3);
    if (isTop || isBottom) {
      midCell.border = {
        ...(isTop ? { top: { style: 'thin' } } : {}),
        ...(isBottom ? { bottom: { style: 'thin' } } : {}),
      };
    }

    const rightCell = wsLaporan.getRow(rowIdx).getCell(4);
    rightCell.border = {
      ...(isTop ? { top: { style: 'thin' } } : {}),
      ...(isBottom ? { bottom: { style: 'thin' } } : {}),
      right: { style: 'thin' },
    };
  }

  return workbook.xlsx.writeBuffer();
}
