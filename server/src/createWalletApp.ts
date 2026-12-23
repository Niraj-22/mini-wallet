import type { Express } from 'express';

export interface WalletAppOptions {
  /** Folder holding the built client. When omitted, only the API is served. */
  clientDir?: string;
}

/** Builds an independent wallet with freshly seeded balances. */
export function createWalletApp(_options: WalletAppOptions = {}): Express {
  throw new Error('Not implemented');
}
