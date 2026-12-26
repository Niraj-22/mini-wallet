import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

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
