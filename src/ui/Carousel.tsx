import {ChevronLeft, ChevronRight} from 'lucide-react';
import {motion} from 'motion/react';
import {Children, type ReactNode, useCallback, useEffect, useRef, useState} from 'react';
import styles from './Carousel.module.css';
import {IconButton} from './IconButton';
import {SectionHeader} from './SectionHeader';

export interface CarouselProps {
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
  variant?: 'book' | 'fact';
  ariaLabel?: string;
  children: ReactNode;
}

export function Carousel({
  title,
  subtitle,
  headerAction,
  variant = 'book',
  ariaLabel,
  children,
}: CarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    syncScrollButtons();
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(syncScrollButtons);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncScrollButtons, children]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(260, el.clientWidth * 0.82),
      behavior: 'smooth',
    });
  };

  const items = Children.toArray(children);

  return (
    <section className={styles.section} aria-label={ariaLabel || title}>
      {title && (
        <SectionHeader
          title={title}
          subtitle={subtitle}
          action={
            <>
              {headerAction}
              <div className={styles.navControls}>
                <IconButton
                  variant="secondary"
                  aria-label={`Previous ${title}`}
                  disabled={!canPrev}
                  onClick={() => scrollByPage(-1)}
                >
                  <ChevronLeft size={20} strokeWidth={1.75} />
                </IconButton>
                <IconButton
                  variant="secondary"
                  aria-label={`Next ${title}`}
                  disabled={!canNext}
                  onClick={() => scrollByPage(1)}
                >
                  <ChevronRight size={20} strokeWidth={1.75} />
                </IconButton>
              </div>
            </>
          }
        />
      )}

      <div className={styles.viewport}>
        <div
          ref={trackRef}
          onScroll={syncScrollButtons}
          className={[
            styles.track,
            variant === 'fact' ? styles.factTrack : styles.bookTrack,
          ].join(' ')}
        >
          {items.map((child, idx) => (
            <motion.div
              key={idx}
              className={styles.item}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0}}
              transition={{
                duration: 0.2,
                delay: Math.min(idx * 0.03, 0.24),
                ease: 'easeOut',
              }}
            >
              {child}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
