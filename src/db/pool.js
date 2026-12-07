import fs from 'node:fs';
import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema.js';

let poolInstance = null;
let dbInstance = null;

export function createPool(tidbConfig) {
  if (poolInstance && dbInstance) {
    return { pool: poolInstance, db: dbInstance };
  }

  const ssl = {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
  };

  if (tidbConfig.sslCaPath) {
    ssl.ca = fs.readFileSync(tidbConfig.sslCaPath, 'utf8');
  }

  poolInstance = mysql.createPool({
    host: tidbConfig.host,
    port: tidbConfig.port,
    user: tidbConfig.user,
    password: tidbConfig.password,
    database: tidbConfig.database,
    dateStrings: true,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    waitForConnections: true,
    connectionLimit: 10,
    ssl,
  });

  dbInstance = drizzle(poolInstance, { schema, mode: 'default' });
  return { pool: poolInstance, db: dbInstance };
}

export function getPool() {
  if (!poolInstance) {
    throw new Error('Database pool has not been initialized. Call createPool() first.');
  }
  return poolInstance;
}

export function getDb() {
  if (!dbInstance) {
    throw new Error('Drizzle DB has not been initialized. Call createPool() first.');
  }
  return dbInstance;
}

export async function closePool() {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    dbInstance = null;
  }
}

export async function withTransaction(fn) {
  return getDb().transaction(fn);
}
