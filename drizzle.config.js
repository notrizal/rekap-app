import 'dotenv/config';
import fs from 'node:fs';
import { defineConfig } from 'drizzle-kit';

const ssl = {
  rejectUnauthorized: true,
};

if (process.env.TIDB_SSL_CA?.trim()) {
  ssl.ca = fs.readFileSync(process.env.TIDB_SSL_CA.trim(), 'utf8');
}

export default defineConfig({
  dialect: 'mysql',
  schema: './src/db/schema.js',
  out: './drizzle',
  dbCredentials: {
    host: process.env.TIDB_HOST || '',
    port: Number(process.env.TIDB_PORT || 4000),
    user: process.env.TIDB_USER || '',
    password: process.env.TIDB_PASSWORD || '',
    database: process.env.TIDB_DATABASE || 'rekap_ikan',
    ssl,
  },
  verbose: true,
  strict: true,
});
