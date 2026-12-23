import { useCallback, useEffect, useRef, useState } from 'react';

const VISIBLE_MS = 6_000;
const MAX_VISIBLE = 2;

export interface ToastMessage {
  id: number;
  personId: string;
  text: string;
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const show = useCallback((personId: string, text: string) => {
    const id = (nextId.current += 1);
    setToasts((current) => [...current, { id, personId, text }].slice(-MAX_VISIBLE));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, VISIBLE_MS);
    timers.current.add(timer);
  }, []);

  return { toasts, show };
}
