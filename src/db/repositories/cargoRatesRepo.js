import { and, asc, desc, eq, lt } from 'drizzle-orm';
import { DEFAULT_CARGO_RATES } from '../../config/defaults.js';
import { getDb } from '../pool.js';
import { cargoRates } from '../schema.js';

export async function getMonthRates(periodMonth) {
  const db = getDb();
  return db
    .select()
    .from(cargoRates)
    .where(eq(cargoRates.period_month, periodMonth))
    .orderBy(asc(cargoRates.cargo_code));
}

/**
 * Ensure cargo rates exist for the given period_month.
 * Copies from the most recent previous month (or latest available month),
 * or seeds DEFAULT_CARGO_RATES if the table is completely empty.
 */
export async function ensureMonthRates(periodMonth) {
  const existing = await getMonthRates(periodMonth);
  if (existing.length > 0) {
    return { rates: existing, source: 'existing' };
  }

  const db = getDb();
  const prevMonths = await db
    .selectDistinct({ period_month: cargoRates.period_month })
    .from(cargoRates)
    .where(lt(cargoRates.period_month, periodMonth))
    .orderBy(desc(cargoRates.period_month))
    .limit(1);

  let sourceMonth = prevMonths[0]?.period_month || null;

  if (!sourceMonth) {
    const anyMonths = await db
      .selectDistinct({ period_month: cargoRates.period_month })
      .from(cargoRates)
      .orderBy(desc(cargoRates.period_month))
      .limit(1);
    sourceMonth = anyMonths[0]?.period_month || null;
  }

  if (sourceMonth) {
    const sourceRates = await getMonthRates(sourceMonth);
    if (sourceRates.length > 0) {
      await db
        .insert(cargoRates)
        .ignore()
        .values(
          sourceRates.map((rate) => ({
            period_month: periodMonth,
            cargo_code: rate.cargo_code,
            city_name: rate.city_name,
            rate_per_box: rate.rate_per_box,
          }))
        );
    }
    return { rates: await getMonthRates(periodMonth), source: `copied:${sourceMonth}` };
  }

  if (DEFAULT_CARGO_RATES.length > 0) {
    await db
      .insert(cargoRates)
      .ignore()
      .values(
        DEFAULT_CARGO_RATES.map((rate) => ({
          period_month: periodMonth,
          cargo_code: rate.cargo_code,
          city_name: rate.city_name,
          rate_per_box: rate.rate_per_box,
        }))
      );
  }
  return { rates: await getMonthRates(periodMonth), source: 'seeded' };
}

export async function upsertRate(periodMonth, cargoCode, ratePerBox, cityName = null) {
  await ensureMonthRates(periodMonth);
  const db = getDb();
  const normalizedCode = cargoCode.trim().toUpperCase();

  const existingRows = await db
    .select({ city_name: cargoRates.city_name })
    .from(cargoRates)
    .where(
      and(
        eq(cargoRates.period_month, periodMonth),
        eq(cargoRates.cargo_code, normalizedCode)
      )
    )
    .limit(1);

  const resolvedCity =
    cityName !== null && cityName !== ''
      ? cityName.trim()
      : existingRows[0]?.city_name || normalizedCode;

  await db
    .insert(cargoRates)
    .values({
      period_month: periodMonth,
      cargo_code: normalizedCode,
      city_name: resolvedCity,
      rate_per_box: ratePerBox,
    })
    .onDuplicateKeyUpdate({
      set: {
        rate_per_box: ratePerBox,
        city_name: resolvedCity,
      },
    });

  const updated = await db
    .select()
    .from(cargoRates)
    .where(
      and(
        eq(cargoRates.period_month, periodMonth),
        eq(cargoRates.cargo_code, normalizedCode)
      )
    )
    .limit(1);

  return updated[0];
}
