import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorCode, ApiErrorDto } from '../../../shared/contracts.ts';
import { StorageUnavailableError } from '../application/ports.ts';
import { WalletError, type WalletErrorCode } from '../domain/errors.ts';

/** A problem with the HTTP request itself. The message is safe to show to the user. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const WALLET_ERROR_STATUS: Record<WalletErrorCode, number> = {
  INVALID_AMOUNT: 400,
  SAME_USER: 400,
  USER_NOT_FOUND: 404,
  INSUFFICIENT_BALANCE: 422,
};

export function toErrorResponse(error: unknown): { status: number; body: ApiErrorDto } {
  if (error instanceof WalletError) {
    return errorResponse(WALLET_ERROR_STATUS[error.code], error.code, error.message);
  }
  if (error instanceof HttpError) return errorResponse(error.status, error.code, error.message);
  if (error instanceof StorageUnavailableError) {
    return errorResponse(503, 'SERVICE_UNAVAILABLE', 'The wallet is unavailable right now. Please try again shortly.');
  }
  if (isClientError(error)) {
    return errorResponse(400, 'INVALID_REQUEST', 'The request could not be read. Send valid JSON of at most 10 KB.');
  }
  return errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
}

export const notFound: RequestHandler = () => {
  throw new HttpError(404, 'NOT_FOUND', 'There is nothing at this address.');
};

/** Express identifies error handlers by their four parameters. */
export const handleErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const { status, body } = toErrorResponse(error);
  // An outage fails every request, so one line each is enough. Anything else needs its stack trace.
  if (status >= 500) console.error(error instanceof StorageUnavailableError ? error.message : error);
  res.status(status).json(body);
};

function errorResponse(status: number, code: ApiErrorCode, message: string) {
  return { status, body: { error: { code, message } } };
}

/** Express and its body parser mark errors caused by the request with a 4xx status. */
function isClientError(error: unknown): boolean {
  if (!(error instanceof Error) || !('status' in error)) return false;
  return typeof error.status === 'number' && error.status >= 400 && error.status < 500;
}
