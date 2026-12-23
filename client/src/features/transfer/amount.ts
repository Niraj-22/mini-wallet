import { formatRupees, toPaise } from '../../lib/money';

export type AmountCheck =
  | { ok: true; amount: number }
  /** Problems that more typing could fix are only worth showing on submit. */
  | { ok: false; message: string; showWhileTyping: boolean };

const COMPLETE = /^\d+(\.\d{1,2})?$/;
const UNFINISHED = /^\d*\.?$/;

/** Pass `balance` as undefined while it is unknown; the server checks it either way. */
export function checkAmount(text: string, balance: number | undefined): AmountCheck {
  const value = text.trim();
  if (value === '') return onSubmit('Enter an amount');
  if (!COMPLETE.test(value)) {
    const message = 'Use digits with up to 2 decimals, such as 250 or 250.50';
    return UNFINISHED.test(value) ? onSubmit(message) : atOnce(message);
  }
  const amount = Number(value);
  if (amount === 0) return onSubmit('Enter an amount above ₹0');
  if (balance === 0) return atOnce('You have no money to send right now');
  if (balance !== undefined && toPaise(amount) > toPaise(balance)) {
    return atOnce(`You can send up to ${formatRupees(balance)}`);
  }
  return { ok: true, amount };
}

const onSubmit = (message: string): AmountCheck => ({ ok: false, message, showWhileTyping: false });
const atOnce = (message: string): AmountCheck => ({ ok: false, message, showWhileTyping: true });
