export type WalletErrorCode = 'INVALID_AMOUNT' | 'SAME_USER' | 'USER_NOT_FOUND' | 'INSUFFICIENT_BALANCE';

/** A request that breaks a wallet rule. The message is safe to show to the user. */
export class WalletError extends Error {
  override readonly name = 'WalletError';
  readonly code: WalletErrorCode;

  constructor(code: WalletErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export const userNotFound = () => new WalletError('USER_NOT_FOUND', 'User not found.');
