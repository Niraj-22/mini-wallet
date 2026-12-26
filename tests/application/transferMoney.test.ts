import { describe, expect, it, vi } from 'vitest';
import { InMemoryEventBus } from '../../server/src/infrastructure/eventBus.ts';
import { createWallet, transferId } from './walletFixture.ts';

describe('TransferMoney', () => {
  it('moves money, records the transfer and announces it', async () => {
    const wallet = await createWallet();
    const listener = vi.fn();
    wallet.events.subscribe(listener);

    const transfer = await wallet.transfer({ fromUserId: 'u1', toUserId: 'u2', amount: 250.5 });

    expect(transfer).toMatchObject({ id: transferId(1), fromUserId: 'u1', toUserId: 'u2', amountPaise: 25_050 });
    expect(await wallet.balances()).toEqual([74_950, 125_050, 100_000, 100_000]);
    expect(await wallet.listTransactions.execute('u1')).toEqual([transfer]);
    expect(listener).toHaveBeenCalledOnce();
  });

  it.each([
    ['INVALID_AMOUNT', { fromUserId: 'x', toUserId: 'x', amount: 0 }],
    ['SAME_USER', { fromUserId: 'x', toUserId: 'x', amount: 1 }],
    ['USER_NOT_FOUND', { fromUserId: 'u1', toUserId: 'x', amount: 1e20 }],
    ['USER_NOT_FOUND', { fromUserId: '__proto__', toUserId: 'u1', amount: 1 }],
    ['INSUFFICIENT_BALANCE', { fromUserId: 'u1', toUserId: 'u2', amount: 1000.01 }],
    ['INSUFFICIENT_BALANCE', { fromUserId: 'u1', toUserId: 'u2', amount: 1e308 }],
  ])('rejects with %s and changes nothing: %j', async (code, command) => {
    const wallet = await createWallet();
    const listener = vi.fn();
    wallet.events.subscribe(listener);

    await expect(wallet.transfer(command)).rejects.toEqual(expect.objectContaining({ code }));

    expect(await wallet.balances()).toEqual([100_000, 100_000, 100_000, 100_000]);
    expect(await wallet.listTransactions.execute('u1')).toEqual([]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('completes even when a subscriber throws, and still tells the others', async () => {
    const wallet = await createWallet();
    const healthy = vi.fn();
    wallet.events.subscribe(() => {
      throw new Error('broken subscriber');
    });
    wallet.events.subscribe(healthy);

    await wallet.transfer({ fromUserId: 'u1', toUserId: 'u2', amount: 1 });

    expect(await wallet.balances()).toEqual([99_900, 100_100, 100_000, 100_000]);
    expect(healthy).toHaveBeenCalledOnce();
  });
});

describe('ListTransactions', () => {
  it('lists only the user\'s own transfers, newest first, even with equal timestamps', async () => {
    const { transfer, listTransactions } = await createWallet();
    await transfer({ fromUserId: 'u1', toUserId: 'u2', amount: 1 });
    await transfer({ fromUserId: 'u3', toUserId: 'u4', amount: 2 });
    await transfer({ fromUserId: 'u2', toUserId: 'u1', amount: 3 });

    expect((await listTransactions.execute('u1')).map((t) => t.id)).toEqual([transferId(3), transferId(1)]);
  });

  it('rejects an unknown user', async () => {
    const { listTransactions } = await createWallet();
    await expect(listTransactions.execute('nope')).rejects.toEqual(expect.objectContaining({ code: 'USER_NOT_FOUND' }));
  });
});

describe('InMemoryEventBus', () => {
  it('stops notifying after unsubscribe', () => {
    const events = new InMemoryEventBus();
    const listener = vi.fn();
    const unsubscribe = events.subscribe(listener);
    unsubscribe();
    events.publish();
    expect(listener).not.toHaveBeenCalled();
  });
});
