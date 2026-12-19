import {ChevronLeft, ChevronRight, HelpCircle, Share2, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {triggerFileDownload} from '../../lib/files';
import {Button, IconButton} from '../../ui';
import {RecapStoryData} from './recommendations';
import {renderRecapCardPng} from './shareCardCanvas';
import styles from './StoryCards.module.css';

interface StoryCardsProps {
  open: boolean;
  story: RecapStoryData | null;
  readerName?: string;
  onClose: () => void;
}

export function StoryCards({open, story, readerName, onClose}: StoryCardsProps) {
  const [index, setIndex] = useState(0);
  const [showWhy, setShowWhy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareMsg, setShareMsg] = useState('');

  useEffect(() => {
    if (open) {
      setIndex(0);
      setShowWhy(false);
      setShareMsg('');
    }
  }, [open, story?.mode]);

  const slides = story?.slides || [];
  const total = slides.length;
  const activeSlide = slides[index] || null;

  useEffect(() => {
    if (!open || !total) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      } else if (event.key === 'ArrowRight') {
        setIndex((i) => Math.min(total - 1, i + 1));
      } else if (event.key === 'ArrowLeft') {
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, total]);

  const handleShareCard = async () => {
    if (!story || !activeSlide) return;
    setSharing(true);
    setShareMsg('');
    try {
      const blob = await renderRecapCardPng({
        slide: activeSlide,
        periodLabel: story.periodLabel,
        readerName,
      });
      const safeSlug = `${story.mode}-${activeSlide.id}.png`;
      const file = new File([blob], safeSlug, {type: 'image/png'});
      const navWithShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (
        typeof navWithShare.share === 'function' &&
        typeof navWithShare.canShare === 'function' &&
        navWithShare.canShare({files: [file]})
      ) {
        await navWithShare.share({
          files: [file],
          title: `${story.periodLabel} on Shelf`,
        });
        setShareMsg('Card shared.');
      } else {
        triggerFileDownload(file);
        setShareMsg('Saved PNG card to your device.');
      }
    } catch {
      setShareMsg('Could not render image card.');
    } finally {
      setSharing(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && story && activeSlide && (
        <motion.div
          className={styles.backdrop}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.18}}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            id="recap-story-modal"
            role="dialog"
            aria-modal="true"
            aria-label={story.periodLabel}
            className={styles.modal}
            initial={{scale: 0.96, opacity: 0}}
            animate={{scale: 1, opacity: 1}}
            exit={{scale: 0.96, opacity: 0}}
            transition={{type: 'spring', duration: 0.24, bounce: 0.08}}
          >
            <div className={styles.topChrome}>
              <div
                className={styles.progressBars}
                style={{gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))`}}
                aria-hidden="true"
              >
                {slides.map((s, idx) => (
                  <div key={s.id} className={styles.progressTrack}>
                    <div
                      className={[
                        styles.progressFill,
                        idx === index ? styles.progressFillActive : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{width: idx <= index ? '100%' : '0%'}}
                    />
                  </div>
                ))}
              </div>

              <div className={styles.headerRow}>
                <p className={styles.periodTitle}>{story.periodLabel}</p>
                <IconButton variant="ghost" aria-label="Close recap" onClick={onClose}>
                  <X size={20} strokeWidth={1.75} />
                </IconButton>
              </div>
            </div>

            <button
              type="button"
              className={styles.tapZoneLeft}
              aria-label="Previous slide"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
            />
            <button
              type="button"
              className={styles.tapZoneRight}
              aria-label="Next slide"
              onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
            />

            <div className={styles.slideBody}>
              <p className={styles.eyebrow}>{activeSlide.eyebrow}</p>
              <h2 className={styles.headline}>{activeSlide.headline}</h2>
              <p className={styles.metric}>{activeSlide.metric}</p>
              <p className={styles.caption}>{activeSlide.caption}</p>
              <p className={styles.footerNote}>{activeSlide.footer}</p>
            </div>

            {showWhy && (
              <div className={styles.whyBox} role="note">
                Computed 100% on your device from your reading sessions, finished books, highlights,
                and saved words. Nothing ever leaves this browser unless you share or back up a file.
              </div>
            )}

            <div className={styles.bottomBar}>
              {shareMsg && (
                <p className={styles.shareStatus} role="status">
                  {shareMsg}
                </p>
              )}

              <div className={styles.navRow}>
                <div className={styles.navArrows}>
                  <IconButton
                    variant="secondary"
                    aria-label="Previous card"
                    disabled={index === 0}
                    onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={18} strokeWidth={1.75} />
                  </IconButton>
                  <IconButton
                    variant="secondary"
                    aria-label="Next card"
                    disabled={index >= total - 1}
                    onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
                  >
                    <ChevronRight size={18} strokeWidth={1.75} />
                  </IconButton>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<HelpCircle size={15} strokeWidth={1.75} />}
                    onClick={() => setShowWhy((v) => !v)}
                  >
                    Why this?
                  </Button>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={sharing}
                  leftIcon={<Share2 size={15} strokeWidth={1.75} />}
                  onClick={() => void handleShareCard()}
                >
                  {sharing ? 'Rendering...' : 'Share image'}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
