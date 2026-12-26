import { describe, expect, it, vi } from 'vitest';
import { createWallet } from './walletFixture.ts';

const answer = (body: string) => ({ status: 200, body });

describe('IdempotentExecutor', () => {
  it('runs once per key and replays the first response', async () => {
    const { idempotent } = await createWallet();
    const second = vi.fn(async () => answer('second'));

    expect(await idempotent.execute('k', async () => answer('first'))).toEqual({
      response: answer('first'),
      replayed: false,
    });
    expect(await idempotent.execute('k', second)).toEqual({ response: answer('first'), replayed: true });
    expect(second).not.toHaveBeenCalled();
  });

  it('makes a second request with the same key wait for the first to finish', async () => {
    const { idempotent } = await createWallet();
    let finish = () => {};
    const started = new Promise<void>((resolve) => {
      void idempotent.execute('k', async () => {
        resolve();
        await new Promise<void>((done) => (finish = done));
        return answer('first');
      });
    });
    await started;
    const second = vi.fn(async () => answer('second'));
    const settled = vi.fn();
    const waiting = idempotent.execute('k', second).then((result) => (settled(), result));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(settled).not.toHaveBeenCalled();

    finish();
    expect(await waiting).toEqual({ response: answer('first'), replayed: true });
    expect(second).not.toHaveBeenCalled();
  });

  it('forgets a key whose operation threw', async () => {
    const { idempotent } = await createWallet();
    await expect(
      idempotent.execute('k', async () => {
        throw new Error('bug');
      }),
    ).rejects.toThrow('bug');
    expect(await idempotent.execute('k', async () => answer('ok'))).toEqual({ response: answer('ok'), replayed: false });
  });
});

describe('afterCommit', () => {
  it('announces a transfer only once it is saved', async () => {
    const { unitOfWork, transferMoney, events } = await createWallet();
    const listener = vi.fn();
    events.subscribe(listener);
    await unitOfWork.run(async (transaction) => {
      await transferMoney.execute(transaction, { fromUserId: 'u1', toUserId: 'u2', amount: 1 });
      expect(listener).not.toHaveBeenCalled();
    });
    expect(listener).toHaveBeenCalledOnce();
  });

  it('never runs after a failure', async () => {
    const { unitOfWork } = await createWallet();
    const action = vi.fn();
    await expect(
      unitOfWork.run(async (transaction) => {
        transaction.afterCommit(action);
        throw new Error('bug');
      }),
    ).rejects.toThrow('bug');
    expect(action).not.toHaveBeenCalled();
  });
});
