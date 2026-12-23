import type { ComponentProps } from 'react';
import styles from './Button.module.css';

/** Use `aria-disabled` rather than `disabled` while busy, so keyboard focus is not lost. */
export function Button(props: ComponentProps<'button'>) {
  return <button className={styles.button} {...props} />;
}
