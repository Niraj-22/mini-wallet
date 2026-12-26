import { expect, it } from 'vitest';
import { WalletError } from '../../server/src/domain/errors.ts';
import { createWallet } from './walletFixture.ts';

/** mulberry32: a small seeded generator, so any failure can be reproduced. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

it.each([1, 42, 2026])('keeps the total at 400000 paise through 300 random transfers (seed %d)', { timeout: 30_000 }, async (seed) => {
  const random = createRandom(seed);
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
  const userIds = ['u1', 'u2', 'u3', 'u4', 'u1', 'u2', 'u3', 'u4', 'ghost'];
  const oddAmounts: unknown[] = [0, -5, 1.005, '10', null, Infinity, 1e20, 1e308];
  const wallet = await createWallet();
  const outcomes = new Map<string, number>();

  for (let step = 0; step < 300; step++) {
    const before = await wallet.balances();
    const amount = random() < 0.15 ? pick(oddAmounts) : Math.ceil(random() * 90_000) / 100;
    let outcome = 'OK';
    try {
      await wallet.transfer({ fromUserId: pick(userIds), toUserId: pick(userIds), amount });
    } catch (error) {
      if (!(error instanceof WalletError)) throw error;
      outcome = error.code;
      expect(await wallet.balances()).toEqual(before);
    }
    outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);

    const balances = await wallet.balances();
    expect(balances.reduce((sum, balance) => sum + balance, 0)).toBe(400_000);
    expect(Math.min(...balances)).toBeGreaterThanOrEqual(0);
  }

  // Guards against the test passing only because every transfer was refused.
  expect(outcomes.get('OK')).toBeGreaterThan(50);
  expect([...outcomes.keys()].sort()).toEqual([
    'INSUFFICIENT_BALANCE', 'INVALID_AMOUNT', 'OK', 'SAME_USER', 'USER_NOT_FOUND',
  ]);
});
