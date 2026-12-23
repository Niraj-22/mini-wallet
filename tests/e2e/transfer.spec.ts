import { API_ROUTES } from '../../shared/contracts';
import {
  actingAs,
  expect,
  expectBalances,
  expectServerState,
  fillTransfer,
  formError,
  openAs,
  retryButton,
  SEEDED,
  sendButton,
  sendForm,
  sendMoney,
  test,
  trackTransferKeys,
  transactions,
} from './support';

test('a lost reply can be retried after a reload, and money moves once', async ({ page, request }) => {
  const keys = trackTransferKeys(page);
  await openAs(page, 'u1');
  await page.route(
    `**${API_ROUTES.transfers}`,
    async (route) => {
      expect((await route.fetch()).status()).toBe(201);
      await route.abort();
    },
    { times: 1 },
  );
  await fillTransfer(page, 'Ravi', '250');
  await sendButton(page).click();

  await expect(retryButton(page)).toBeVisible();
  await expect(page.getByText(/couldn.t confirm/i).first()).toBeVisible();
  await expect(sendForm(page).getByRole('button', { name: /^Send/, disabled: false })).toHaveCount(0);
  await expectServerState(request, [750, 1250, 1000, 1000], 1);

  await page.reload();
  await expect(actingAs(page)).toHaveValue('u1');
  await expect(retryButton(page)).toBeVisible();
  await retryButton(page).click();

  await expect(retryButton(page)).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: '₹250.00' }).first()).toBeVisible();
  await expectBalances(page, ['₹750.00', '₹1,250.00', '₹1,000.00', '₹1,000.00']);
  await expect(transactions(page)).toHaveCount(1);
  await expectServerState(request, [750, 1250, 1000, 1000], 1);

  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});

test('a double click on Send makes one transfer', async ({ page, request }) => {
  const keys = trackTransferKeys(page);
  await openAs(page, 'u1');
  await fillTransfer(page, 'Ravi', '100');
  await sendButton(page).dblclick();
  await expectBalances(page, ['₹900.00', '₹1,100.00', '₹1,000.00', '₹1,000.00']);
  await expect(transactions(page)).toHaveCount(1);
  expect(keys).toHaveLength(1);
  await expectServerState(request, [900, 1100, 1000, 1000], 1);
});

test('two clicks before the page can re-render make one transfer', async ({ page, request }) => {
  const keys = trackTransferKeys(page);
  await openAs(page, 'u1');
  await fillTransfer(page, 'Ravi', '100');
  await sendButton(page).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expectBalances(page, ['₹900.00', '₹1,100.00', '₹1,000.00', '₹1,000.00']);
  expect(keys).toHaveLength(1);
  await expectServerState(request, [900, 1100, 1000, 1000], 1);
});

for (const [label, amount] of [
  ['more than the balance', '1000.01'],
  ['zero', '0'],
  ['three decimals', '1.005'],
  ['text', 'abc'],
] as const) {
  test(`an amount of ${label} shows an error and moves nothing`, async ({ page, request }) => {
    await openAs(page, 'u1');
    await fillTransfer(page, 'Ravi', amount);
    await sendButton(page).click();
    await expect(formError(page).first()).toBeVisible();
    await expectBalances(page, SEEDED);
    await expect(transactions(page)).toHaveCount(0);
    await expectServerState(request, [1000, 1000, 1000, 1000], 0);
  });
}

test('the acting user follows the selector and the URL', async ({ page }) => {
  await openAs(page, 'u1');
  await sendMoney(page, 'Ravi', '40');
  await actingAs(page).selectOption('u2');
  await expect(page).toHaveURL(/[?&]user=u2\b/);
  await expect(transactions(page)).toContainText('Received from Asha');
  await expect(transactions(page)).toContainText('+₹40.00');
  await expect(sendForm(page).getByRole('radio', { name: 'Ravi' })).toHaveCount(0);

  await page.goto('/?user=nobody');
  await expect(actingAs(page)).toHaveValue('u1');
});

test.describe('on a 375px wide phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('nothing scrolls sideways and sending works', async ({ page, request }) => {
    const overflow = () =>
      page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        return Math.max(scrollWidth, document.body.scrollWidth) - clientWidth;
      });
    await openAs(page, 'u1');
    expect(await overflow()).toBeLessThanOrEqual(0);
    await sendMoney(page, 'Ravi', '250');
    await expectBalances(page, ['₹750.00', '₹1,250.00', '₹1,000.00', '₹1,000.00']);
    await expect(transactions(page)).toContainText('Sent to Ravi');
    expect(await overflow()).toBeLessThanOrEqual(0);
    await expectServerState(request, [750, 1250, 1000, 1000], 1);
  });
});
