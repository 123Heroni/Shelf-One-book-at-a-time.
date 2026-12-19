import {motion, type HTMLMotionProps} from 'motion/react';
import {type ReactNode} from 'react';
import styles from './IconButton.module.css';

export type IconButtonVariant = 'secondary' | 'ghost' | 'floating';

export interface IconButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: IconButtonVariant;
  'aria-label': string;
  children: ReactNode;
}

export function IconButton({
  variant = 'secondary',
  className = '',
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  const classes = [styles.iconBtn, styles[variant], className].filter(Boolean).join(' ');

  return (
    <motion.button
      type={type}
      className={classes}
      whileTap={rest.disabled ? undefined : {scale: 0.94}}
      transition={{duration: 0.12}}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
