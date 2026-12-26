export interface Config {
  databaseUrl: string;
  port: number;
  trustedProxies: number;
}

/** A setting is missing or wrong. The message says how to fix it. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Reads settings from the environment, and from a `.env` file when there is one. */
export function loadConfig(): Config {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new ConfigError('DATABASE_URL is not set. Copy .env.example to .env, or set it in your hosting dashboard.');
  }
  return { databaseUrl, port: wholeNumber('PORT', 3000), trustedProxies: wholeNumber('TRUSTED_PROXIES', 0) };
}

function wholeNumber(name: string, fallback: number): number {
  const text = process.env[name];
  if (!text) return fallback;
  if (!/^\d+$/.test(text)) throw new ConfigError(`${name} must be a whole number, not "${text}".`);
  return Number(text);
}
