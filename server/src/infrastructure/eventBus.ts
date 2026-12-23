import type { WalletEvents } from '../application/ports.ts';

export class InMemoryEventBus implements WalletEvents {
  private readonly listeners = new Set<() => void>();

  publish(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        console.error('Wallet event listener failed', error);
      }
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
