import {X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {type ReactNode, useEffect, useId, useState} from 'react';
import {createPortal} from 'react-dom';
import {IconButton} from './IconButton';
import styles from './Sheet.module.css';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  titleId?: string;
  desktopMode?: 'drawer' | 'modal';
  ariaLabel?: string;
  id?: string;
  children: ReactNode;
}

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return desktop;
}

export function Sheet({
  open,
  onClose,
  title,
  titleId,
  desktopMode = 'drawer',
  ariaLabel,
  id,
  children,
}: SheetProps) {
  const isDesktop = useIsDesktop();
  const generatedId = useId();
  const headingId = titleId || generatedId;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  const initialAnim = !isDesktop
    ? {y: '100%', opacity: 0.9}
    : desktopMode === 'drawer'
      ? {x: '100%', opacity: 0.9}
      : {scale: 0.96, opacity: 0};

  const animateAnim = !isDesktop
    ? {y: 0, opacity: 1}
    : desktopMode === 'drawer'
      ? {x: 0, opacity: 1}
      : {scale: 1, opacity: 1};

  const exitAnim = !isDesktop
    ? {y: '100%', opacity: 0}
    : desktopMode === 'drawer'
      ? {x: '100%', opacity: 0}
      : {scale: 0.96, opacity: 0};

  const backdropClasses = [
    styles.backdrop,
    desktopMode === 'drawer' ? styles.backdropDrawer : styles.backdropModal,
  ].join(' ');

  const panelClasses = [
    styles.panel,
    desktopMode === 'drawer' ? styles.panelDrawer : styles.panelModal,
  ].join(' ');

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          className={backdropClasses}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.18}}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            id={id}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? headingId : undefined}
            aria-label={!title ? ariaLabel : undefined}
            className={panelClasses}
            initial={initialAnim}
            animate={animateAnim}
            exit={exitAnim}
            transition={{type: 'spring', duration: 0.24, bounce: 0.08}}
          >
            <div className={styles.dragHandle} aria-hidden="true">
              <span className={styles.dragBar} />
            </div>

            {title && (
              <div className={styles.header}>
                <div className={styles.titleWrap}>
                  <h2 id={headingId} className="type-h2">
                    {title}
                  </h2>
                </div>
                <IconButton variant="ghost" aria-label="Close" onClick={onClose}>
                  <X size={20} strokeWidth={1.75} />
                </IconButton>
              </div>
            )}

            <div className={styles.body}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
}
