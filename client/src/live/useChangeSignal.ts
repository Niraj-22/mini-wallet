import { useEffect, useEffectEvent, useState } from 'react';
import { openChangeStream } from './changeStream';

const POLL_INTERVAL_MS = 2_000;

export type StreamState = 'connecting' | 'open' | 'lost';

interface ChangeSignalHandlers {
  /** The wallet has changed, or may have changed unseen. */
  onChange: () => void;
  /** Called every 2 seconds, with whether the stream is covering us. */
  onTick: (streamOpen: boolean) => void;
}

/** Visible tabs listen to the event stream. Hidden tabs close it, to free one of the browser's few connections. */
export function useChangeSignal({ onChange, onTick }: ChangeSignalHandlers): StreamState {
  const [state, setState] = useState<StreamState>('connecting');
  const change = useEffectEvent(onChange);
  const tick = useEffectEvent(onTick);

  useEffect(() => {
    let open = false;
    let closeStream: (() => void) | undefined;

    const update = (next: StreamState) => {
      open = next === 'open';
      setState(next);
    };
    const connect = () => {
      closeStream = openChangeStream({
        onOpen: () => {
          update('open');
          change();
        },
        onChanged: () => change(),
        onLost: () => update('lost'),
      });
    };
    const disconnect = () => {
      closeStream?.();
      closeStream = undefined;
      update('connecting');
    };
    const onVisibilityChange = () => {
      disconnect();
      if (document.visibilityState === 'hidden') return;
      connect();
      change();
    };

    if (document.visibilityState !== 'hidden') connect();
    const timer = setInterval(() => tick(open), POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      disconnect();
    };
  }, []);

  return state;
}
