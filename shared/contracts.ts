/** Types and constants shared by the server, the client and the tests. Amounts are in rupees. */

export const API_ROUTES = {
  users: '/api/users',
  transfers: '/api/transfers',
  transactions: (userId: string) => `/api/users/${encodeURIComponent(userId)}/transactions`,
  events: '/api/events',
} as const;

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IDEMPOTENCY_REPLAYED_HEADER = 'Idempotency-Replayed';

/** Name of the server-sent event that follows every successful transfer. */
export const WALLET_CHANGED_EVENT = 'changed';

export interface UserDto {
  id: string;
  name: string;
  balance: number;
}

export interface TransferRequestDto {
  fromUserId: string;
  toUserId: string;
  amount: number;
}

export interface TransferDto extends TransferRequestDto {
  id: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

export type TransactionType = 'sent' | 'received';

export interface TransactionDto extends TransferDto {
  type: TransactionType;
}

export type ApiErrorCode =
  | 'MISSING_IDEMPOTENCY_KEY'
  | 'INVALID_REQUEST'
  | 'INVALID_AMOUNT'
  | 'SAME_USER'
  | 'USER_NOT_FOUND'
  | 'INSUFFICIENT_BALANCE'
  | 'NOT_FOUND'
  | 'TOO_MANY_REQUESTS'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface ApiErrorDto {
  error: { code: ApiErrorCode; message: string };
}
