import {
  API_ROUTES,
  IDEMPOTENCY_KEY_HEADER,
  type ApiErrorDto,
  type TransactionDto,
  type TransferDto,
  type TransferRequestDto,
  type UserDto,
} from '@shared/contracts';

const READ_TIMEOUT_MS = 5_000;
const TRANSFER_TIMEOUT_MS = 10_000;

/** One intended payment. Retrying it with the same key can never move money twice. */
export interface TransferAttempt {
  key: string;
  request: TransferRequestDto;
}

export type TransferOutcome =
  | { kind: 'sent'; transfer: TransferDto }
  | { kind: 'rejected'; message: string }
  /** No definite answer arrived, so the money may or may not have moved. */
  | { kind: 'unconfirmed' };

export const fetchUsers = (signal: AbortSignal) => getJson<UserDto[]>(API_ROUTES.users, signal);

export const fetchTransactions = (userId: string, signal: AbortSignal) =>
  getJson<TransactionDto[]>(API_ROUTES.transactions(userId), signal);

export async function postTransfer({ key, request }: TransferAttempt): Promise<TransferOutcome> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TRANSFER_TIMEOUT_MS);
  try {
    const response = await fetch(API_ROUTES.transfers, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_KEY_HEADER]: key },
      body: JSON.stringify(request),
      signal: timeout.signal,
    });
    const body: unknown = await response.json();
    if (response.ok) return { kind: 'sent', transfer: body as TransferDto };
    // 429 says nothing about an earlier try with this key, which may have moved the money.
    if (response.status < 500 && response.status !== 429 && isApiError(body)) return { kind: 'rejected', message: body.error.message };
    return { kind: 'unconfirmed' };
  } catch {
    return { kind: 'unconfirmed' };
  } finally {
    clearTimeout(timer);
  }
}

async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
  });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as T;
}

function isApiError(body: unknown): body is ApiErrorDto {
  return typeof (body as ApiErrorDto | null)?.error?.message === 'string';
}
