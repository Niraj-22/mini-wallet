import { describe, expect, it } from 'vitest';
import { moveMoney } from '../../server/src/domain/transfer.ts';

const asha = { id: 'u1', name: 'Asha', balancePaise: 1_000 };
const ravi = { id: 'u2', name: 'Ravi', balancePaise: 500 };

describe('moveMoney', () => {
  it('returns new balances and leaves the originals alone', () => {
    const moved = moveMoney(asha, ravi, 300);

    expect(moved.sender.balancePaise).toBe(700);
    expect(moved.receiver.balancePaise).toBe(800);
    expect(asha.balancePaise).toBe(1_000);
    expect(ravi.balancePaise).toBe(500);
  });

  it('allows sending the whole balance', () => {
    expect(moveMoney(asha, ravi, 1_000).sender.balancePaise).toBe(0);
  });

  it.each([1_001, Infinity])('refuses %d paise when the sender has 1000', (amount) => {
    expect(() => moveMoney(asha, ravi, amount)).toThrow(expect.objectContaining({ code: 'INSUFFICIENT_BALANCE' }));
  });
});
