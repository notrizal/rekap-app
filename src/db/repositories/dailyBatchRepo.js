import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm';
import { getDb, withTransaction } from '../pool.js';
import { dailyBatches, operationalCosts, salesItems } from '../schema.js';

function getMonthDateBounds(periodMonth) {
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const start = `${periodMonth}-01`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const end = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  return { start, end };
}

export async function findByDate(saleDate) {
  const db = getDb();
  const rows = await db
    .select()
    .from(dailyBatches)
    .where(eq(dailyBatches.sale_date, saleDate))
    .limit(1);
  return rows[0] || null;
}

async function insertBatchChildren(tx, batchId, itemsList, opCostsList) {
  if (itemsList.length > 0) {
    await tx.insert(salesItems).values(
      itemsList.map((item, idx) => ({
        batch_id: batchId,
        line_order: idx + 1,
        destination: item.destination,
        destination_city: item.destination_city,
        is_cargo: Boolean(item.is_cargo),
        box_count: item.box_count,
        cargo_rate: item.cargo_rate,
        buyer_name: item.buyer_name,
        fish_size: item.fish_size,
        fish_type: item.fish_type,
        qty: item.qty,
        unit_price: item.unit_price,
        modal_unit_price: item.modal_unit_price,
      }))
    );
  }

  if (opCostsList.length > 0) {
    await tx.insert(operationalCosts).values(
      opCostsList.map((op, idx) => ({
        batch_id: batchId,
        line_order: idx + 1,
        label: op.label,
        qty: op.qty,
        unit_cost: op.unit_cost,
      }))
    );
  }
}

export async function insertDailyBatch(tx, batchData, itemsList, opCostsList) {
  const [res] = await tx.insert(dailyBatches).values({
    sale_date: batchData.sale_date,
    raw_text: batchData.raw_text,
    has_cargo: Boolean(batchData.has_cargo),
    pickup_fee: batchData.pickup_fee,
    quarantine_count: batchData.quarantine_count,
    quarantine_unit_fee: batchData.quarantine_unit_fee,
  });
  const batchId = Number(res.insertId);
  await insertBatchChildren(tx, batchId, itemsList, opCostsList);
  return batchId;
}

export async function replaceDailyBatch(tx, existingId, batchData, itemsList, opCostsList) {
  await tx.delete(salesItems).where(eq(salesItems.batch_id, existingId));
  await tx.delete(operationalCosts).where(eq(operationalCosts.batch_id, existingId));
  await tx
    .update(dailyBatches)
    .set({
      raw_text: batchData.raw_text,
      has_cargo: Boolean(batchData.has_cargo),
      pickup_fee: batchData.pickup_fee,
      quarantine_count: batchData.quarantine_count,
      quarantine_unit_fee: batchData.quarantine_unit_fee,
    })
    .where(eq(dailyBatches.id, existingId));

  await insertBatchChildren(tx, existingId, itemsList, opCostsList);
  return existingId;
}

export async function deleteByDate(saleDate) {
  return withTransaction(async (tx) => {
    const rows = await tx
      .select({ id: dailyBatches.id })
      .from(dailyBatches)
      .where(eq(dailyBatches.sale_date, saleDate))
      .limit(1);

    if (rows.length === 0) {
      return false;
    }

    const batchId = rows[0].id;
    await tx.delete(salesItems).where(eq(salesItems.batch_id, batchId));
    await tx.delete(operationalCosts).where(eq(operationalCosts.batch_id, batchId));
    await tx.delete(dailyBatches).where(eq(dailyBatches.id, batchId));
    return true;
  });
}

async function hydrateBatches(batches) {
  if (batches.length === 0) {
    return [];
  }

  const db = getDb();
  const batchIds = batches.map((b) => b.id);

  const [salesRows, opRows] = await Promise.all([
    db
      .select()
      .from(salesItems)
      .where(inArray(salesItems.batch_id, batchIds))
      .orderBy(asc(salesItems.batch_id), asc(salesItems.line_order)),
    db
      .select()
      .from(operationalCosts)
      .where(inArray(operationalCosts.batch_id, batchIds))
      .orderBy(asc(operationalCosts.batch_id), asc(operationalCosts.line_order)),
  ]);

  const salesByBatch = new Map();
  for (const row of salesRows) {
    if (!salesByBatch.has(row.batch_id)) salesByBatch.set(row.batch_id, []);
    salesByBatch.get(row.batch_id).push({
      ...row,
      is_cargo: Boolean(row.is_cargo),
      box_count: Number(row.box_count),
      cargo_rate: Number(row.cargo_rate),
      qty: Number(row.qty),
      unit_price: Number(row.unit_price),
      modal_unit_price: Number(row.modal_unit_price),
    });
  }

  const opsByBatch = new Map();
  for (const row of opRows) {
    if (!opsByBatch.has(row.batch_id)) opsByBatch.set(row.batch_id, []);
    opsByBatch.get(row.batch_id).push({
      ...row,
      qty: Number(row.qty),
      unit_cost: Number(row.unit_cost),
    });
  }

  return batches.map((b) => ({
    ...b,
    has_cargo: Boolean(b.has_cargo),
    pickup_fee: Number(b.pickup_fee),
    quarantine_count: Number(b.quarantine_count),
    quarantine_unit_fee: Number(b.quarantine_unit_fee),
    salesItems: salesByBatch.get(b.id) || [],
    operationalCosts: opsByBatch.get(b.id) || [],
  }));
}

export async function getBatchWithDetailsByDate(saleDate) {
  const db = getDb();
  const batches = await db
    .select()
    .from(dailyBatches)
    .where(eq(dailyBatches.sale_date, saleDate))
    .limit(1);

  const hydrated = await hydrateBatches(batches);
  return hydrated[0] || null;
}

export async function getMonthlyBatchesWithDetails(periodMonth) {
  const db = getDb();
  const { start, end } = getMonthDateBounds(periodMonth);

  const batches = await db
    .select()
    .from(dailyBatches)
    .where(and(gte(dailyBatches.sale_date, start), lt(dailyBatches.sale_date, end)))
    .orderBy(asc(dailyBatches.sale_date));

  return hydrateBatches(batches);
}
