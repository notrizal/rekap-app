import {
  bigint,
  boolean,
  date,
  int,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

export const dailyBatches = mysqlTable('daily_batches', {
  id: int('id').autoincrement().primaryKey(),
  sale_date: date('sale_date', { mode: 'string' }).notNull().unique(),
  raw_text: text('raw_text').notNull(),
  has_cargo: boolean('has_cargo').notNull().default(false),
  pickup_fee: int('pickup_fee').notNull().default(0),
  quarantine_count: int('quarantine_count').notNull().default(0),
  quarantine_unit_fee: int('quarantine_unit_fee').notNull().default(0),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow().onUpdateNow(),
});

export const salesItems = mysqlTable('sales_items', {
  id: int('id').autoincrement().primaryKey(),
  batch_id: int('batch_id')
    .notNull()
    .references(() => dailyBatches.id, { onDelete: 'cascade' }),
  line_order: int('line_order').notNull(),
  destination: varchar('destination', { length: 100 }).notNull(),
  destination_city: varchar('destination_city', { length: 100 }).notNull(),
  is_cargo: boolean('is_cargo').notNull().default(false),
  box_count: int('box_count').notNull().default(0),
  cargo_rate: int('cargo_rate').notNull().default(0),
  buyer_name: varchar('buyer_name', { length: 100 }).notNull(),
  fish_size: varchar('fish_size', { length: 32 }).notNull(),
  fish_type: varchar('fish_type', { length: 64 }).notNull().default('Patin'),
  qty: int('qty').notNull(),
  unit_price: int('unit_price').notNull(),
  modal_unit_price: int('modal_unit_price').notNull(),
});

export const operationalCosts = mysqlTable('operational_costs', {
  id: int('id').autoincrement().primaryKey(),
  batch_id: int('batch_id')
    .notNull()
    .references(() => dailyBatches.id, { onDelete: 'cascade' }),
  line_order: int('line_order').notNull(),
  label: varchar('label', { length: 100 }).notNull(),
  qty: int('qty').notNull().default(1),
  unit_cost: int('unit_cost').notNull(),
});

export const productionBatches = mysqlTable('production_batches', {
  id: int('id').autoincrement().primaryKey(),
  period_month: varchar('period_month', { length: 7 }).notNull().unique(),
  raw_text: text('raw_text').notNull(),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow().onUpdateNow(),
});

export const productionItems = mysqlTable('production_items', {
  id: int('id').autoincrement().primaryKey(),
  batch_id: int('batch_id')
    .notNull()
    .references(() => productionBatches.id, { onDelete: 'cascade' }),
  line_order: int('line_order').notNull(),
  source_name: varchar('source_name', { length: 100 }).notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
});

export const cargoRates = mysqlTable(
  'cargo_rates',
  {
    id: int('id').autoincrement().primaryKey(),
    period_month: varchar('period_month', { length: 7 }).notNull(),
    cargo_code: varchar('cargo_code', { length: 32 }).notNull(),
    city_name: varchar('city_name', { length: 100 }).notNull().default(''),
    rate_per_box: int('rate_per_box').notNull(),
  },
  (table) => [
    uniqueIndex('uq_period_cargo').on(table.period_month, table.cargo_code),
  ]
);

export const fishModalCosts = mysqlTable(
  'fish_modal_costs',
  {
    id: int('id').autoincrement().primaryKey(),
    fish_type: varchar('fish_type', { length: 64 }).notNull(),
    fish_size: varchar('fish_size', { length: 32 }).notNull(),
    modal_price: int('modal_price').notNull(),
  },
  (table) => [
    uniqueIndex('uq_fish_type_size').on(table.fish_type, table.fish_size),
  ]
);

export const buyerAliases = mysqlTable('buyer_aliases', {
  id: int('id').autoincrement().primaryKey(),
  short_name: varchar('short_name', { length: 64 }).notNull().unique(),
  display_name: varchar('display_name', { length: 100 }).notNull(),
});

export const appSettings = mysqlTable('app_settings', {
  setting_key: varchar('setting_key', { length: 64 }).primaryKey(),
  setting_value: int('setting_value').notNull(),
});
