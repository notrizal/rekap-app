import { asc, sql } from 'drizzle-orm';
import { getDb } from '../pool.js';
import { buyerAliases } from '../schema.js';

export async function getAllBuyerAliases() {
  const db = getDb();
  return db
    .select()
    .from(buyerAliases)
    .orderBy(asc(buyerAliases.short_name));
}

export async function upsertBuyerAlias(shortName, displayName) {
  const db = getDb();
  await db
    .insert(buyerAliases)
    .values({
      short_name: shortName,
      display_name: displayName,
    })
    .onDuplicateKeyUpdate({
      set: { display_name: displayName },
    });
}

export async function deleteBuyerAlias(shortName) {
  const db = getDb();
  const [result] = await db
    .delete(buyerAliases)
    .where(sql`LOWER(${buyerAliases.short_name}) = LOWER(${shortName})`);
  return result.affectedRows > 0;
}
