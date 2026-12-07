import assert from 'node:assert/strict';
import test from 'node:test';
import { getTableConfig } from 'drizzle-orm/mysql-core';
import drizzleConfig from '../drizzle.config.js';
import * as buyersRepo from '../src/db/repositories/buyersRepo.js';
import * as cargoRatesRepo from '../src/db/repositories/cargoRatesRepo.js';
import * as dailyBatchRepo from '../src/db/repositories/dailyBatchRepo.js';
import * as modalCostsRepo from '../src/db/repositories/modalCostsRepo.js';
import * as productionRepo from '../src/db/repositories/productionRepo.js';
import * as settingsRepo from '../src/db/repositories/settingsRepo.js';
import * as schema from '../src/db/schema.js';

test('Drizzle schema defines all 9 tables with expected keys, modes, and cascades', () => {
  const tables = [
    schema.dailyBatches,
    schema.salesItems,
    schema.operationalCosts,
    schema.productionBatches,
    schema.productionItems,
    schema.cargoRates,
    schema.fishModalCosts,
    schema.buyerAliases,
    schema.appSettings,
  ];

  assert.equal(tables.length, 9);

  const dailyCfg = getTableConfig(schema.dailyBatches);
  assert.equal(dailyCfg.name, 'daily_batches');
  const saleDateCol = dailyCfg.columns.find((c) => c.name === 'sale_date');
  assert.equal(saleDateCol.columnType, 'MySqlDateString');
  assert.equal(saleDateCol.dataType, 'string');
  assert.equal(saleDateCol.isUnique, true);

  const salesCfg = getTableConfig(schema.salesItems);
  assert.equal(salesCfg.name, 'sales_items');
  assert.equal(salesCfg.foreignKeys.length, 1);
  assert.equal(salesCfg.foreignKeys[0].onDelete, 'cascade');

  const opCfg = getTableConfig(schema.operationalCosts);
  assert.equal(opCfg.name, 'operational_costs');
  assert.equal(opCfg.foreignKeys[0].onDelete, 'cascade');

  const prodBatchCfg = getTableConfig(schema.productionBatches);
  assert.equal(prodBatchCfg.name, 'production_batches');

  const prodItemsCfg = getTableConfig(schema.productionItems);
  assert.equal(prodItemsCfg.name, 'production_items');
  assert.equal(prodItemsCfg.foreignKeys[0].onDelete, 'cascade');
  const amountCol = prodItemsCfg.columns.find((c) => c.name === 'amount');
  assert.equal(amountCol.columnType, 'MySqlBigInt53');
  assert.equal(amountCol.dataType, 'number');

  const cargoCfg = getTableConfig(schema.cargoRates);
  assert.equal(cargoCfg.name, 'cargo_rates');
  assert.equal(cargoCfg.indexes.length, 1);
  assert.equal(cargoCfg.indexes[0].config.name, 'uq_period_cargo');
  assert.equal(cargoCfg.indexes[0].config.unique, true);

  const modalCfg = getTableConfig(schema.fishModalCosts);
  assert.equal(modalCfg.name, 'fish_modal_costs');
  assert.equal(modalCfg.indexes[0].config.name, 'uq_fish_type_size');
  assert.equal(modalCfg.indexes[0].config.unique, true);

  const buyerCfg = getTableConfig(schema.buyerAliases);
  assert.equal(buyerCfg.name, 'buyer_aliases');

  const settingsCfg = getTableConfig(schema.appSettings);
  assert.equal(settingsCfg.name, 'app_settings');
  const pkCol = settingsCfg.columns.find((c) => c.name === 'setting_key');
  assert.equal(pkCol.primary, true);
});

test('drizzle.config.js and all repositories load cleanly', () => {
  assert.equal(drizzleConfig.dialect, 'mysql');
  assert.equal(drizzleConfig.schema, './src/db/schema.js');
  assert.equal(typeof settingsRepo.getAllSettings, 'function');
  assert.equal(typeof cargoRatesRepo.ensureMonthRates, 'function');
  assert.equal(typeof modalCostsRepo.getAllModalCosts, 'function');
  assert.equal(typeof buyersRepo.getAllBuyerAliases, 'function');
  assert.equal(typeof dailyBatchRepo.getMonthlyBatchesWithDetails, 'function');
  assert.equal(typeof productionRepo.getMonthlyProductionWithItems, 'function');
});
