import {AnimatePresence, motion} from 'motion/react';
import {type CSSProperties, type ReactNode, useEffect, useRef} from 'react';
import styles from './Popover.module.css';

export interface PopoverProps {
  open: boolean;
  onClose?: () => void;
  arrow?: 'none' | 'top' | 'bottom';
  className?: string;
  style?: CSSProperties;
  id?: string;
  role?: string;
  ariaLabel?: string;
  children: ReactNode;
}

export function Popover({
  open,
  onClose,
  arrow = 'none',
  className = '',
  style,
  id,
  role = 'dialog',
  ariaLabel,
  children,
}: PopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => {
      window.addEventListener('mousedown', onPointerDown);
    }, 0);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          id={id}
          role={role}
          aria-label={ariaLabel}
          className={[styles.popover, className].filter(Boolean).join(' ')}
          style={style}
          initial={{opacity: 0, scale: 0.96, y: arrow === 'bottom' ? 6 : -6}}
          animate={{opacity: 1, scale: 1, y: 0}}
          exit={{opacity: 0, scale: 0.96, y: arrow === 'bottom' ? 4 : -4}}
          transition={{duration: 0.16, ease: 'easeOut'}}
        >
          {arrow === 'top' && <span className={styles.arrowTop} aria-hidden="true" />}
          {arrow === 'bottom' && <span className={styles.arrowBottom} aria-hidden="true" />}
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
