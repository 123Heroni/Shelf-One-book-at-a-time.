import {motion, type HTMLMotionProps} from 'motion/react';
import {type ReactNode} from 'react';
import styles from './Card.module.css';

export type CardSurface = 'panel' | 'hero';
export type CardPadding = 'compact' | 'default' | 'spacious';

export interface CardProps extends HTMLMotionProps<'div'> {
  surface?: CardSurface;
  padding?: CardPadding;
  interactive?: boolean;
  children: ReactNode;
}

export function Card({
  surface = 'panel',
  padding = 'default',
  interactive = false,
  className = '',
  children,
  ...rest
}: CardProps) {
  const padClass =
    padding === 'compact'
      ? styles.padCompact
      : padding === 'spacious'
        ? styles.padSpacious
        : styles.padDefault;

  const classes = [
    styles.card,
    styles[surface],
    padClass,
    interactive ? styles.interactive : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <motion.div
      className={classes}
      whileHover={interactive ? {y: -2} : undefined}
      whileTap={interactive ? {scale: 0.985} : undefined}
      transition={{duration: 0.15, ease: 'easeOut'}}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
