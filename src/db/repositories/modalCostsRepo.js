import { and, asc, sql } from 'drizzle-orm';
import { getDb } from '../pool.js';
import { fishModalCosts } from '../schema.js';

export async function getAllModalCosts() {
  const db = getDb();
  return db
    .select()
    .from(fishModalCosts)
    .orderBy(asc(fishModalCosts.fish_type), asc(fishModalCosts.fish_size));
}

export async function upsertModalCost(fishType, fishSize, modalPrice) {
  const db = getDb();
  await db
    .insert(fishModalCosts)
    .values({
      fish_type: fishType,
      fish_size: fishSize,
      modal_price: modalPrice,
    })
    .onDuplicateKeyUpdate({
      set: { modal_price: modalPrice },
    });
}

export async function deleteModalCost(fishType, fishSize) {
  const db = getDb();
  const [result] = await db
    .delete(fishModalCosts)
    .where(
      and(
        sql`LOWER(${fishModalCosts.fish_type}) = LOWER(${fishType})`,
        sql`LOWER(${fishModalCosts.fish_size}) = LOWER(${fishSize})`
      )
    );
  return result.affectedRows > 0;
}
