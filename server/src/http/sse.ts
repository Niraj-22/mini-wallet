import type { RequestHandler } from 'express';
import { WALLET_CHANGED_EVENT } from '../../../shared/contracts.ts';
import type { WalletEvents } from '../application/ports.ts';

const HEARTBEAT_MS = 15_000;

export function streamWalletEvents(events: WalletEvents): RequestHandler {
  return (req, res) => {
    res.type('text/event-stream');
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.flushHeaders();

    // Browsers ignore events that have no data line.
    const unsubscribe = events.subscribe(() => res.write(`event: ${WALLET_CHANGED_EVENT}\ndata: {}\n\n`));
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), HEARTBEAT_MS);

    const stop = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };
    res.on('close', stop);
    // Writing to a connection that has just dropped emits an error, which would crash the process if unhandled.
    res.on('error', stop);
  };
}
