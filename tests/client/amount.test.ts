import { describe, expect, it } from 'vitest';
import { checkAmount } from '../../client/src/features/transfer/amount';

describe('checkAmount', () => {
  it.each([
    ['250', 250],
    ['0.01', 0.01],
    ['1.1', 1.1],
    ['100.10', 100.1],
    [' 40 ', 40],
    ['1000', 1000],
  ])('accepts %j', (text, amount) => {
    expect(checkAmount(text, 1000)).toEqual({ ok: true, amount });
  });

  it.each(['abc', '-5', '1.005', '1,000', '1e3', '₹5', '1.2.3', '+5'])(
    'explains the format for %j while typing',
    (text) => {
      expect(checkAmount(text, 1000)).toMatchObject({
        ok: false,
        showWhileTyping: true,
        message: expect.stringContaining('up to 2 decimals'),
      });
    },
  );

  it.each(['', '  ', '0', '0.00', '12.', '.'])('waits for submit before complaining about %j', (text) => {
    expect(checkAmount(text, 1000)).toMatchObject({ ok: false, showWhileTyping: false });
  });

  it('names the most that can be sent when the amount is above the balance', () => {
    expect(checkAmount('750.01', 750)).toMatchObject({
      ok: false,
      showWhileTyping: true,
      message: 'You can send up to ₹750.00',
    });
  });

  it('says so when there is nothing to send', () => {
    expect(checkAmount('1', 0)).toMatchObject({ ok: false, message: 'You have no money to send right now' });
  });

  it('leaves the balance check to the server until the balance is known', () => {
    expect(checkAmount('5000', undefined)).toEqual({ ok: true, amount: 5000 });
  });
});
