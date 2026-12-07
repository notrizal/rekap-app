import 'dotenv/config';

const REQUIRED_ENV_VARS = [
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_USER_ID',
  'TIDB_HOST',
  'TIDB_USER',
  'TIDB_PASSWORD',
  'TIDB_DATABASE',
];

export function loadEnvConfig() {
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`
    );
  }

  const allowedUserId = Number(process.env.TELEGRAM_USER_ID);
  if (!Number.isSafeInteger(allowedUserId) || allowedUserId <= 0) {
    throw new Error('TELEGRAM_USER_ID must be a positive integer.');
  }

  const tidbPort = Number(process.env.TIDB_PORT || 4000);
  if (!Number.isInteger(tidbPort) || tidbPort <= 0) {
    throw new Error('TIDB_PORT must be a valid positive integer.');
  }

  return {
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN.trim(),
    telegramUserId: allowedUserId,
    tidb: {
      host: process.env.TIDB_HOST.trim(),
      port: tidbPort,
      user: process.env.TIDB_USER.trim(),
      password: process.env.TIDB_PASSWORD,
      database: process.env.TIDB_DATABASE.trim(),
      sslCaPath: process.env.TIDB_SSL_CA?.trim() || '',
    },
  };
}
