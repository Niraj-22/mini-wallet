import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createTestDatabase } from '../support/database';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

const start = (env: Record<string, string>) =>
  spawnSync(process.execPath, ['--import', 'tsx', 'server/src/main.ts'], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 20_000,
  });

describe('starting the server', () => {
  // An empty value counts as set, so a developer's .env file does not interfere.
  it.each([
    ['without a database', { DATABASE_URL: '' }, /^DATABASE_URL is not set\..*\n$/],
    ['with a bad port', { DATABASE_URL: 'postgres://x', PORT: 'abc' }, /^PORT must be a whole number.*\n$/],
    ['with an unreachable database', { DATABASE_URL: 'postgres://a:hidden-password@127.0.0.1:1/x' }, /^Database unavailable: .*\n$/],
  ])('stops with one clear line %s', { timeout: 25_000 }, (_label, env, message) => {
    const { status, stderr } = start(env);
    expect(stderr).toMatch(message);
    expect(stderr).not.toContain('hidden-password');
    expect(status).toBe(1);
  });
});

describe('stopping the server', () => {
  // Windows ends processes without a signal they could react to.
  it.skipIf(process.platform === 'win32')('exits cleanly on SIGTERM while a tab is connected', async () => {
    const database = await createTestDatabase();
    const port = 41_873;
    const server = spawn(process.execPath, ['--import', 'tsx', 'server/src/main.ts'], {
      cwd: ROOT,
      env: { ...process.env, DATABASE_URL: database.url, PORT: String(port) },
      stdio: 'ignore',
    });
    try {
      const stream = await vi.waitFor(() => fetch(`http://localhost:${port}/api/events`), { timeout: 10_000 });
      expect(stream.status).toBe(200);
      stream.body!.getReader().read().catch(() => {});

      const stoppedAt = Date.now();
      server.kill('SIGTERM');
      expect(await once(server, 'exit')).toEqual([0, null]);
      expect(Date.now() - stoppedAt).toBeLessThan(5_000);
    } finally {
      server.kill('SIGKILL');
      await database.drop();
    }
  });
});
