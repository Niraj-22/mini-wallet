import { spawn, type ChildProcess } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { API_ROUTES, type TransactionDto, type UserDto } from '../../shared/contracts';
import { createTestDatabase } from '../support/database';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const LIVE_UPDATE_LIMIT = 3000;

/** The production server in one process of its own, so stopping it leaves nothing behind. */
export class WalletServer {
  private child: ChildProcess | undefined;
  private log = '';

  constructor(
    readonly port: number,
    private readonly databaseUrl: string,
  ) {}

  get url() {
    return `http://localhost:${this.port}`;
  }

  get isRunning() {
    return this.child !== undefined && this.child.exitCode === null && this.child.signalCode === null;
  }

  async start() {
    // Same entry point as `npm start`, without the npm and tsx wrapper processes.
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/src/main.ts'], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(this.port), DATABASE_URL: this.databaseUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.child = child;
    child.stdout.on('data', (chunk) => (this.log += chunk));
    child.stderr.on('data', (chunk) => (this.log += chunk));

    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`Server exited early:\n${this.log}`);
      if (await this.responds()) return;
      await delay(100);
    }
    await this.stop();
    throw new Error(`Server did not start on port ${this.port}:\n${this.log}`);
  }

  async stop() {
    const child = this.child;
    this.child = undefined;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill('SIGKILL');
    await exited;
  }

  private async responds() {
    try {
      return (await fetch(this.url + API_ROUTES.users)).ok;
    } catch {
      return false;
    }
  }
}

async function isFree(port: number) {
  const probe = createServer();
  return new Promise<boolean>((resolve) => {
    probe.once('error', () => resolve(false));
    probe.listen(port, () => probe.close(() => resolve(true)));
  });
}

/** Random, so that two test runs on one machine never end up sharing a server. */
async function findFreePort() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const port = randomInt(20_000, 40_000);
    if (await isFree(port)) return port;
  }
  throw new Error('No free port');
}

/** Every test gets a freshly seeded server; pages and API requests use it as their base URL. */
export const test = base.extend<{ server: WalletServer }>({
  server: async ({}, use) => {
    const database = await createTestDatabase();
    const server = new WalletServer(await findFreePort(), database.url);
    try {
      await server.start();
      await use(server);
      expect(server.isRunning, 'the server under test stopped by itself').toBe(true);
    } finally {
      await server.stop();
      await database.drop();
    }
  },
  baseURL: async ({ server }, use) => use(server.url),
});

export { expect };

export const actingAs = (page: Page) => page.getByLabel('Acting as');
export const sendForm = (page: Page) => page.getByRole('form', { name: 'Send money' });
export const sendButton = (page: Page) => sendForm(page).getByRole('button', { name: /^Send/ });
export const retryButton = (page: Page) => page.getByRole('button', { name: 'Retry transfer' });
export const formError = (page: Page) => page.getByRole('alert').filter({ hasText: /\S/ });
export const transactions = (page: Page) => page.getByRole('region', { name: 'Transactions' }).getByRole('listitem');

const NAMES = ['Asha', 'Ravi', 'Meena', 'Kiran'];
export const SEEDED = ['₹1,000.00', '₹1,000.00', '₹1,000.00', '₹1,000.00'];

/** Checks all four balances and the total. The time limit covers the whole check. */
export async function expectBalances(page: Page, balances: string[], timeout = 5000) {
  await expect(async () => {
    const region = page.getByRole('region', { name: 'Balances' });
    const rows = await region.getByRole('listitem').allInnerTexts();
    expect(rows).toHaveLength(4);
    rows.forEach((row, i) => {
      expect(row).toContain(NAMES[i]);
      expect(row).toContain(balances[i]);
    });
    expect(await region.innerText()).toContain('₹4,000.00');
  }).toPass({ timeout, intervals: [50] });
}

export async function openAs(page: Page, userId: string, balances = SEEDED) {
  await page.goto(`/?user=${userId}`);
  await expect(actingAs(page)).toHaveValue(userId);
  await expectBalances(page, balances);
}

/** Radios may be visually hidden, so this clicks the label, as a person would. */
export async function fillTransfer(page: Page, receiver: string, amount: string) {
  const radio = page.getByRole('radio', { name: receiver });
  await sendForm(page).locator('label').filter({ has: radio }).click();
  await expect(sendForm(page).getByRole('radio', { name: receiver })).toBeChecked();
  await sendForm(page).getByRole('textbox', { name: 'Amount' }).fill(amount);
}

export async function sendMoney(page: Page, receiver: string, amount: string) {
  await fillTransfer(page, receiver, amount);
  const response = page.waitForResponse((res) => res.url().endsWith(API_ROUTES.transfers));
  await sendButton(page).click();
  expect((await response).status()).toBe(201);
}

export function trackTransferKeys(page: Page) {
  const keys: (string | undefined)[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith(API_ROUTES.transfers)) keys.push(req.headers()['idempotency-key']);
  });
  return keys;
}

/** What the server believes, regardless of what the page shows. */
export async function expectServerState(request: APIRequestContext, balances: number[], transfersOfAsha: number) {
  const users = (await (await request.get(API_ROUTES.users)).json()) as UserDto[];
  expect(users.map((user) => user.balance)).toEqual(balances);
  const history = (await (await request.get(API_ROUTES.transactions('u1'))).json()) as TransactionDto[];
  expect(history).toHaveLength(transfersOfAsha);
}
