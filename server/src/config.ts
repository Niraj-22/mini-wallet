export interface Config {
  databaseUrl: string;
  port: number;
  trustedProxies: number;
}

/** Reads settings from the environment, and from a `.env` file when there is one. */
export function loadConfig(): Config {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const { DATABASE_URL, PORT, TRUSTED_PROXIES } = process.env;
  if (!DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env, or set it in your hosting dashboard.');
  }
  return { databaseUrl: DATABASE_URL, port: Number(PORT || 3000), trustedProxies: Number(TRUSTED_PROXIES || 0) };
}
