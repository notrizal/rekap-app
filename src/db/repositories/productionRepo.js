import { asc, eq } from 'drizzle-orm';
import { getDb, withTransaction } from '../pool.js';
import { productionBatches, productionItems } from '../schema.js';

export async function findByMonth(periodMonth) {
  const db = getDb();
  const rows = await db
    .select()
    .from(productionBatches)
    .where(eq(productionBatches.period_month, periodMonth))
    .limit(1);
  return rows[0] || null;
}

async function insertProductionItems(tx, batchId, items) {
  if (items.length === 0) return;
  await tx.insert(productionItems).values(
    items.map((item, idx) => ({
      batch_id: batchId,
      line_order: idx + 1,
      source_name: item.source_name,
      amount: item.amount,
    }))
  );
}

export async function insertProduction(tx, periodMonth, rawText, items) {
  const [res] = await tx.insert(productionBatches).values({
    period_month: periodMonth,
    raw_text: rawText,
  });
  const batchId = Number(res.insertId);
  await insertProductionItems(tx, batchId, items);
  return batchId;
}

export async function replaceProduction(tx, existingId, rawText, items) {
  await tx.delete(productionItems).where(eq(productionItems.batch_id, existingId));
  await tx
    .update(productionBatches)
    .set({ raw_text: rawText })
    .where(eq(productionBatches.id, existingId));
  await insertProductionItems(tx, existingId, items);
  return existingId;
}

export async function deleteByMonth(periodMonth) {
  return withTransaction(async (tx) => {
    const rows = await tx
      .select({ id: productionBatches.id })
      .from(productionBatches)
      .where(eq(productionBatches.period_month, periodMonth))
      .limit(1);

    if (rows.length === 0) {
      return false;
    }

    const batchId = rows[0].id;
    await tx.delete(productionItems).where(eq(productionItems.batch_id, batchId));
    await tx.delete(productionBatches).where(eq(productionBatches.id, batchId));
    return true;
  });
}

export async function getMonthlyProductionWithItems(periodMonth) {
  const batch = await findByMonth(periodMonth);
  if (!batch) {
    return { batch: null, items: [] };
  }

  const db = getDb();
  const items = await db
    .select()
    .from(productionItems)
    .where(eq(productionItems.batch_id, batch.id))
    .orderBy(asc(productionItems.line_order));

  return {
    batch,
    items: items.map((it) => ({ ...it, amount: Number(it.amount) })),
  };
}
