/** The four seeded people, in display order. Each has an Indian banknote colour. */
export const PEOPLE = [
  { id: 'u1', name: 'Asha', colour: 'var(--lavender)' },
  { id: 'u2', name: 'Ravi', colour: 'var(--yellow)' },
  { id: 'u3', name: 'Meena', colour: 'var(--blue)' },
  { id: 'u4', name: 'Kiran', colour: 'var(--magenta)' },
] as const;

export type Person = (typeof PEOPLE)[number];

export const DEFAULT_PERSON: Person = PEOPLE[0];

export const findPerson = (id: string | null): Person | undefined => PEOPLE.find((person) => person.id === id);

export const getPerson = (id: string): Person => findPerson(id) ?? DEFAULT_PERSON;
