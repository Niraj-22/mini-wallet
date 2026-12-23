import { useEffect, useState } from 'react';
import { DEFAULT_PERSON, findPerson, getPerson, type Person } from '../lib/people';

const PARAM = 'user';

/** The acting user lives in the URL, so every tab has its own. `initialId` overrides the URL on load. */
export function useActingUser(initialId?: string): [Person, (id: string) => void] {
  const [person, setPerson] = useState<Person>(
    () => findPerson(initialId ?? new URLSearchParams(window.location.search).get(PARAM)) ?? DEFAULT_PERSON,
  );

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(PARAM) === person.id) return;
    url.searchParams.set(PARAM, person.id);
    window.history.replaceState(window.history.state, '', url);
  }, [person]);

  return [person, (id) => setPerson(getPerson(id))];
}
