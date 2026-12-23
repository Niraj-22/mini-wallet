import { describe, expect, it } from 'vitest';
import { paiseToRupees, rupeesToPaise } from '../../server/src/domain/money.ts';

describe('rupeesToPaise', () => {
  it.each([
    [0.01, 1],
    [1.1, 110],
    [100.1, 10_010],
    [0.29, 29],
    [1000, 100_000],
  ])('converts ₹%d to %d paise', (rupees, paise) => {
    expect(rupeesToPaise(rupees)).toBe(paise);
  });

  it('converts every two-decimal amount up to ₹4,000 exactly', () => {
    for (let paise = 1; paise <= 400_000; paise++) {
      if (rupeesToPaise(paise / 100) !== paise) throw new Error(`Lost precision at ${paise} paise`);
    }
  });

  it.each([1e20, 1e308])('accepts %d as a valid, if unaffordable, amount', (rupees) => {
    expect(rupeesToPaise(rupees)).toBeGreaterThan(400_000);
  });

  it.each([
    '100', null, undefined, true, {}, [100], 0, -0, -5, -0.01, 1.005, 0.001, 0.005, 5e-324,
    JSON.parse('1e999'), Number.NaN,
  ])('rejects %j', (value) => {
    expect(() => rupeesToPaise(value)).toThrow(expect.objectContaining({ code: 'INVALID_AMOUNT' }));
  });
});

describe('paiseToRupees', () => {
  it.each([[0, 0], [1, 0.01], [10_010, 100.1], [100_000, 1000]])('converts %d paise to ₹%d', (paise, rupees) => {
    expect(paiseToRupees(paise)).toBe(rupees);
  });
});
