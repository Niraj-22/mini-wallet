import { expect, it } from 'vitest';
import { formatRupees, sumRupees } from '../../client/src/lib/money';

it('formats rupees with Indian digit grouping', () => {
  expect(formatRupees(1000)).toBe('₹1,000.00');
  expect(formatRupees(123456.7)).toBe('₹1,23,456.70');
});

it('adds in paise, so decimals do not drift', () => {
  expect(sumRupees([0.1, 0.2])).toBe(0.3);
  expect(sumRupees([999.99, 1000.01, 1000, 1000])).toBe(4000);
});
