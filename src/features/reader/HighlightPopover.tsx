import {Check, Copy, Link2, MessageSquarePlus, Share2, Trash2} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useRef, useState} from 'react';
import {
  HighlightColor,
  HighlightRecord,
  RippleRecord,
  ThreadLinkRecord,
  ThreadRecord,
} from '../../db/schema';
import {HIGHLIGHT_COLORS} from '../../lib/annotations';
import {Button} from '../../ui';
import styles from './ReaderPage.module.css';

interface ThreadPopoverProps {
  highlight: HighlightRecord | null;
  thread?: ThreadRecord | null;
  ripples?: RippleRecord[];
  connectedItems?: Array<{link: ThreadLinkRecord; otherThread: ThreadRecord}>;
  anchorRect: DOMRect | null;
  onChangeColor: (id: string, color: HighlightColor) => Promise<void>;
  onAddRipple: (threadId: string, text: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onConnect: (threadId: string) => void;
  onJumpToThread?: (thread: ThreadRecord) => void;
  onCopy: (highlight: HighlightRecord) => void;
  onShare: (highlight: HighlightRecord, ripples: RippleRecord[]) => void;
  onClose: () => void;
}

export function HighlightPopover({
  highlight,
  thread,
  ripples = [],
  connectedItems = [],
  anchorRect,
  onChangeColor,
  onAddRipple,
  onDelete,
  onConnect,
  onJumpToThread,
  onCopy,
  onShare,
  onClose,
}: ThreadPopoverProps) {
  const popRef = useRef<HTMLDivElement | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    if (highlight) {
      setNoteDraft('');
      setComposing(ripples.length === 0 && !highlight.hasHighlight);
    }
  }, [highlight, ripples.length]);

  useEffect(() => {
    if (!highlight) return;
    const onPointerDown = (event: PointerEvent) => {
      if (popRef.current && !popRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    const timer = window.setTimeout(() => {
      document.addEventListener('pointerdown', onPointerDown);
    }, 0);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [highlight, onClose]);

  let left = 16;
  let top = 80;
  if (anchorRect && typeof window !== 'undefined') {
    const width = Math.min(370, window.innerWidth - 24);
    left = Math.max(
      12,
      Math.min(
        window.innerWidth - width - 12,
        anchorRect.left + anchorRect.width / 2 - width / 2,
      ),
    );
    const below = anchorRect.bottom + 10;
    if (below + 280 <= window.innerHeight) {
      top = below;
    } else {
      top = Math.max(68, anchorRect.top - 290);
    }
  }

  return (
    <AnimatePresence>
      {highlight && anchorRect && (
        <motion.div
          ref={popRef}
          id="highlight-popover"
          className={styles.highlightPop}
          role="dialog"
          aria-label="Statement thread"
          style={{left: `${left}px`, top: `${top}px`}}
          initial={{opacity: 0, scale: 0.96, y: 4}}
          animate={{opacity: 1, scale: 1, y: 0}}
          exit={{opacity: 0, scale: 0.96}}
          transition={{duration: 0.14, ease: 'easeOut'}}
        >
          <div className={styles.highlightPopHeader}>
            <div className={styles.swatchGroup} role="group" aria-label="Change highlight color">
              {HIGHLIGHT_COLORS.map((c) => {
                const active = highlight.hasHighlight && highlight.color === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={[
                      styles.swatchBtn,
                      active ? styles.swatchBtnActive : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={`${c.label} color`}
                    aria-pressed={active}
                    onClick={() => void onChangeColor(highlight.id, c.id)}
                  >
                    <span className={styles.swatchDot} style={{backgroundColor: c.hex}} />
                  </button>
                );
              })}
            </div>

            <div className={styles.highlightPopIcons}>
              <button
                type="button"
                className={styles.popIconBtn}
                aria-label="Connect to another statement"
                title="Connect"
                onClick={() => {
                  const id = thread?.id || highlight.id;
                  onClose();
                  onConnect(id);
                }}
              >
                <Link2 size={15} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={styles.popIconBtn}
                aria-label="Copy quote"
                title="Copy"
                onClick={() => onCopy(highlight)}
              >
                <Copy size={15} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={styles.popIconBtn}
                aria-label="Share Ripple card"
                title="Share card"
                onClick={() => onShare(highlight, ripples)}
              >
                <Share2 size={15} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={[styles.popIconBtn, styles.popIconDanger].join(' ')}
                aria-label="Delete highlight"
                title="Delete"
                onClick={() => {
                  void onDelete(highlight.id);
                  onClose();
                }}
              >
                <Trash2 size={15} strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <p className={styles.popoverQuoteSnippet}>&ldquo;{highlight.quote.trim()}&rdquo;</p>

          {ripples.length > 0 && (
            <div className={styles.popoverRippleList}>
              {ripples.map((r) => (
                <div key={r.id} className={styles.popoverRippleItem}>
                  <span className={styles.rippleChapterTag}>
                    From {r.writtenAtChapterLabel || `Chapter ${r.writtenAtChapter + 1}`}
                  </span>
                  <p className={styles.popoverRippleText}>{r.text}</p>
                </div>
              ))}
            </div>
          )}

          {connectedItems.length > 0 && (
            <div className={styles.popoverLinksList}>
              {connectedItems.map(({link, otherThread}) => (
                <button
                  key={link.id}
                  type="button"
                  className={styles.popoverLinkChip}
                  onClick={() => {
                    onClose();
                    onJumpToThread?.(otherThread);
                  }}
                >
                  <Link2 size={12} strokeWidth={1.75} />
                  <span>
                    {link.label ? `${link.label}: ` : ''}
                    &ldquo;{otherThread.anchor.quote.trim().slice(0, 42)}
                    {otherThread.anchor.quote.trim().length > 42 ? '...' : ''}&rdquo;
                  </span>
                </button>
              ))}
            </div>
          )}

          {!composing ? (
            <div className={styles.highlightNotePreview}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<MessageSquarePlus size={14} strokeWidth={1.75} />}
                onClick={() => setComposing(true)}
              >
                Add ripple
              </Button>
            </div>
          ) : (
            <form
              className={styles.highlightNoteForm}
              onSubmit={(e) => {
                e.preventDefault();
                const text = noteDraft.trim();
                if (!text) return;
                void onAddRipple(thread?.id || highlight.id, text).then(() => {
                  setNoteDraft('');
                  setComposing(false);
                });
              }}
            >
              <textarea
                className={styles.noteTextarea}
                rows={3}
                placeholder="Add a thought or ripple..."
                aria-label="Passage ripple note"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                autoFocus
              />
              <div className={styles.highlightNoteActions}>
                <Button variant="ghost" size="sm" onClick={() => setComposing(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!noteDraft.trim()}
                  leftIcon={<Check size={14} strokeWidth={1.75} />}
                >
                  Save ripple
                </Button>
              </div>
            </form>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
