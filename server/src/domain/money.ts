import { WalletError } from './errors.ts';

const PAISE_PER_RUPEE = 100;

/**
 * Validates an untrusted rupee amount and converts it to integer paise.
 * Amounts near the top of the number range become Infinity, which no balance can cover.
 */
export function rupeesToPaise(amount: unknown): number {
  if (!isValidRupeeAmount(amount)) {
    throw new WalletError('INVALID_AMOUNT', 'Amount must be a number above 0 with at most 2 decimals.');
  }
  return Math.round(amount * PAISE_PER_RUPEE);
}

export function paiseToRupees(paise: number): number {
  return paise / PAISE_PER_RUPEE;
}

function isValidRupeeAmount(amount: unknown): amount is number {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return false;
  return Number.isInteger(amount) || Math.round(amount * PAISE_PER_RUPEE) / PAISE_PER_RUPEE === amount;
}
