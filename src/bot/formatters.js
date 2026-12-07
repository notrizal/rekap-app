export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatRp(num) {
  const value = Number(num || 0);
  const abs = Math.abs(value).toLocaleString('id-ID');
  return value < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

export function formatNum(num) {
  return Number(num || 0).toLocaleString('id-ID');
}

export function formatErrors(title, errors) {
  const list = errors.map((e) => `• ${escapeHtml(e)}`).join('\n');
  return `❌ <b>${escapeHtml(title)}</b>\n\n${list}`;
}

export function formatDailySuccess(summary, isRevision = false) {
  const verb = isRevision ? 'direvisi' : 'disimpan';
  return [
    `✅ <b>Data penjualan ${escapeHtml(summary.displayDate)} berhasil ${verb}!</b>`,
    `• Jumlah baris jual: <b>${summary.salesCount}</b> (${formatNum(summary.totalSalesQty)} ekor)`,
    `• Omzet Penjualan (K): <b>${formatRp(summary.totalOmzet)}</b>`,
    `• Biaya Modal (D): <b>${formatRp(summary.totalModal)}</b>`,
    `• Biaya Operasional: <b>${formatRp(summary.totalOpCost)}</b>${
      summary.hasCargo ? ` (termasuk Jemputan & ${summary.quarantineCount}x Karantina)` : ''
    }`,
  ].join('\n');
}

export function formatProductionSuccess(summary, isRevision = false) {
  const verb = isRevision ? 'direvisi' : 'disimpan';
  return [
    `✅ <b>Data produksi ${escapeHtml(summary.label)} (${escapeHtml(summary.displayMonth)}) berhasil ${verb}!</b>`,
    `• Jumlah sumber: <b>${summary.itemCount}</b>`,
    `• Total Pemasukan Produksi: <b>${formatRp(summary.totalAmount)}</b>`,
  ].join('\n');
}

export function formatDailyCheckMessage({ displayDate, canonicalText, summary }) {
  const copyText = `/revisi\n${canonicalText}`;
  const headerLines = [
    `📋 <b>Data penjualan ${escapeHtml(displayDate)}</b> (${summary.salesCount} baris · ${formatNum(summary.totalSalesQty)} ekor)`,
    `Omzet: <b>${formatRp(summary.totalOmzet)}</b> | Modal: <b>${formatRp(summary.totalModal)}</b>`,
  ];

  if (summary.hasCargo) {
    headerLines.push(
      `Auto-Kargo: Jemputan ${formatRp(summary.pickupFee)} + Box ${formatRp(summary.cargoBoxCost)} + ${summary.quarantineCount}x Karantina ${formatRp(summary.quarantineCost)}`
    );
  }

  return `${headerLines.join('\n')}\n\n<pre>${escapeHtml(copyText)}</pre>`;
}
