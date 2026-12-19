import {motion, type HTMLMotionProps} from 'motion/react';
import {type ReactNode} from 'react';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  leftIcon,
  rightIcon,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    styles.btn,
    styles[variant],
    size === 'sm' ? styles.sm : size === 'lg' ? styles.lg : '',
    fullWidth ? styles.fullWidth : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <motion.button
      type={type}
      className={classes}
      whileTap={rest.disabled ? undefined : {scale: 0.98}}
      transition={{duration: 0.12}}
      {...rest}
    >
      {leftIcon && <span className={styles.iconSlot}>{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className={styles.iconSlot}>{rightIcon}</span>}
    </motion.button>
  );
}
