import { describe, expect, it, vi } from 'vitest';
import { createWallet } from './walletFixture.ts';

describe('TransferMoney', () => {
  it('moves money, records the transfer and announces it', () => {
    const wallet = createWallet();
    const listener = vi.fn();
    wallet.events.subscribe(listener);

    const transfer = wallet.transferMoney.execute({ fromUserId: 'u1', toUserId: 'u2', amount: 250.5 });

    expect(transfer).toMatchObject({ id: 't1', fromUserId: 'u1', toUserId: 'u2', amountPaise: 25_050 });
    expect(wallet.balances()).toEqual([74_950, 125_050, 100_000, 100_000]);
    expect(wallet.listTransactions.execute('u1')).toEqual([transfer]);
    expect(listener).toHaveBeenCalledOnce();
  });

  it.each([
    ['INVALID_AMOUNT', { fromUserId: 'x', toUserId: 'x', amount: 0 }],
    ['SAME_USER', { fromUserId: 'x', toUserId: 'x', amount: 1 }],
    ['USER_NOT_FOUND', { fromUserId: 'u1', toUserId: 'x', amount: 1e20 }],
    ['USER_NOT_FOUND', { fromUserId: '__proto__', toUserId: 'u1', amount: 1 }],
    ['INSUFFICIENT_BALANCE', { fromUserId: 'u1', toUserId: 'u2', amount: 1000.01 }],
    ['INSUFFICIENT_BALANCE', { fromUserId: 'u1', toUserId: 'u2', amount: 1e308 }],
  ])('rejects with %s and changes nothing: %j', (code, command) => {
    const wallet = createWallet();
    const listener = vi.fn();
    wallet.events.subscribe(listener);

    expect(() => wallet.transferMoney.execute(command)).toThrow(expect.objectContaining({ code }));

    expect(wallet.balances()).toEqual([100_000, 100_000, 100_000, 100_000]);
    expect(wallet.listTransactions.execute('u1')).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('completes even when a subscriber throws, and still tells the others', () => {
    const wallet = createWallet();
    const healthy = vi.fn();
    wallet.events.subscribe(() => {
      throw new Error('broken subscriber');
    });
    wallet.events.subscribe(healthy);

    wallet.transferMoney.execute({ fromUserId: 'u1', toUserId: 'u2', amount: 1 });

    expect(wallet.balances()).toEqual([99_900, 100_100, 100_000, 100_000]);
    expect(healthy).toHaveBeenCalledOnce();
  });
});

describe('ListTransactions', () => {
  it('lists only the user\'s own transfers, newest first, even with equal timestamps', () => {
    const { transferMoney, listTransactions } = createWallet();
    transferMoney.execute({ fromUserId: 'u1', toUserId: 'u2', amount: 1 });
    transferMoney.execute({ fromUserId: 'u3', toUserId: 'u4', amount: 2 });
    transferMoney.execute({ fromUserId: 'u2', toUserId: 'u1', amount: 3 });

    expect(listTransactions.execute('u1').map((t) => t.id)).toEqual(['t3', 't1']);
  });

  it('rejects an unknown user', () => {
    const { listTransactions } = createWallet();
    expect(() => listTransactions.execute('nope')).toThrow(expect.objectContaining({ code: 'USER_NOT_FOUND' }));
  });
});

describe('InMemoryEventBus', () => {
  it('stops notifying after unsubscribe', () => {
    const { events } = createWallet();
    const listener = vi.fn();
    const unsubscribe = events.subscribe(listener);
    unsubscribe();
    events.publish();
    expect(listener).not.toHaveBeenCalled();
  });
});
