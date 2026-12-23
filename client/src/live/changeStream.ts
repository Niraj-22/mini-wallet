import { API_ROUTES, WALLET_CHANGED_EVENT } from '@shared/contracts';

const RECREATE_DELAY_MS = 2_000;

interface ChangeStreamHandlers {
  onOpen: () => void;
  onChanged: () => void;
  onLost: () => void;
}

/** Listens for wallet changes until the returned function is called. */
export function openChangeStream({ onOpen, onChanged, onLost }: ChangeStreamHandlers): () => void {
  let source: EventSource;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function connect() {
    source = new EventSource(API_ROUTES.events);
    source.addEventListener('open', onOpen);
    source.addEventListener(WALLET_CHANGED_EVENT, onChanged);
    source.addEventListener('error', () => {
      onLost();
      // Browsers reconnect after a dropped connection, but give up for good after a non-200 reply.
      if (source.readyState === EventSource.CLOSED) timer = setTimeout(connect, RECREATE_DELAY_MS);
    });
  }

  connect();
  return () => {
    clearTimeout(timer);
    source.close();
  };
}
