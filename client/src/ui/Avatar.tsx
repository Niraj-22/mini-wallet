import type { CSSProperties } from 'react';
import type { Person } from '../lib/people';
import styles from './Avatar.module.css';

/** Decorative: always shown next to the person's name. */
export function Avatar({ person }: { person: Person }) {
  return (
    <span className={styles.avatar} style={{ '--avatar-person': person.colour } as CSSProperties} aria-hidden="true">
      {person.name[0]}
    </span>
  );
}
