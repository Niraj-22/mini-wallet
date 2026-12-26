import {
  actingAs,
  expect,
  expectBalances,
  LIVE_UPDATE_LIMIT,
  openAs,
  sendMoney,
  test,
  transactions,
} from './support';
import type { Page } from '@playwright/test';

// Two pages and a server each: slow on a busy machine. The 3 second limit itself is not relaxed.
test.describe.configure({ timeout: 90_000 });

/** A reload would wipe the marker. */
const markPage = (page: Page) => page.evaluate(() => void Object.assign(window, { notReloaded: true }));
const expectNotReloaded = async (page: Page) =>
  expect(await page.evaluate(() => 'notReloaded' in window), 'page was reloaded').toBe(true);

async function expectLiveUpdate(asha: Page, ravi: Page) {
  await markPage(ravi);
  await sendMoney(asha, 'Ravi', '250');
  const sentAt = Date.now();
  const remaining = () => Math.max(1, LIVE_UPDATE_LIMIT - (Date.now() - sentAt));

  await expectBalances(ravi, ['₹750.00', '₹1,250.00', '₹1,000.00', '₹1,000.00'], remaining());
  await expect(transactions(ravi)).toHaveCount(1, { timeout: remaining() });
  await expect(transactions(ravi)).toContainText('Received from Asha', { timeout: remaining() });
  await expect(transactions(ravi)).toContainText('+₹250.00');
  await expectNotReloaded(ravi);

  await expectBalances(asha, ['₹750.00', '₹1,250.00', '₹1,000.00', '₹1,000.00']);
  await expect(transactions(asha)).toHaveCount(1);
  await expect(transactions(asha)).toContainText('Sent to Ravi');
  await expect(transactions(asha)).toContainText('−₹250.00');
}

test('a send shows up in another tab within 3 seconds', async ({ context }) => {
  const [asha, ravi] = [await context.newPage(), await context.newPage()];
  await openAs(asha, 'u1');
  await openAs(ravi, 'u2');
  await expectLiveUpdate(asha, ravi);
  await expect(actingAs(asha)).toHaveValue('u1');
  await expect(actingAs(ravi)).toHaveValue('u2');
});

test('polling alone meets the 3 second limit', async ({ context }) => {
  let blocked = 0;
  await context.route('**/api/events', (route) => {
    blocked++;
    return route.abort();
  });
  const [asha, ravi] = [await context.newPage(), await context.newPage()];
  await openAs(asha, 'u1');
  await openAs(ravi, 'u2');
  await expect.poll(() => blocked).toBeGreaterThanOrEqual(2);
  await expectLiveUpdate(asha, ravi);
});

test('open tabs recover from a server restart, with money and history kept', async ({ context, server }) => {
  const [asha, ravi] = [await context.newPage(), await context.newPage()];
  await openAs(asha, 'u1');
  await openAs(ravi, 'u2');
  await sendMoney(asha, 'Ravi', '250');
  await expectBalances(ravi, ['₹750.00', '₹1,250.00', '₹1,000.00', '₹1,000.00']);
  await Promise.all([markPage(asha), markPage(ravi)]);

  await server.stop();
  await ravi.waitForTimeout(3000); // Long enough for polls and reconnects to fail.
  await server.start();

  for (const [page, name] of [[asha, 'Asha'], [ravi, 'Ravi']] as const) {
    await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expectBalances(page, ['₹750.00', '₹1,250.00', '₹1,000.00', '₹1,000.00']);
    await expect(transactions(page), `${name} keeps the history`).toHaveCount(1);
    await expectNotReloaded(page);
  }
  // Live updates work again, not just the one refetch.
  await sendMoney(ravi, 'Asha', '100');
  await expectBalances(asha, ['₹850.00', '₹1,150.00', '₹1,000.00', '₹1,000.00'], LIVE_UPDATE_LIMIT);
  await expect(transactions(asha)).toHaveCount(2);
  await expectNotReloaded(asha);
});
