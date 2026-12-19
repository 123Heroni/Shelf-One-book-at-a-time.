import {BookOpen, Copy, Link2, MessageSquarePlus, Search, Share2} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useRef} from 'react';
import {HighlightColor} from '../../db/schema';
import {HIGHLIGHT_COLORS, SelectionAnchor} from '../../lib/annotations';
import styles from './ReaderPage.module.css';

export interface ActiveSelectionState {
  anchor: SelectionAnchor;
  contextBefore: string;
  contextAfter: string;
  rect: DOMRect;
  firstWord: string;
  sentenceContext: string;
}

interface SelectionToolbarProps {
  selection: ActiveSelectionState | null;
  onHighlight: (color: HighlightColor) => void;
  onAddNote: () => void;
  onConnect: () => void;
  onAddWordToLearn: () => void;
  onLookUp: () => void;
  onCopy: () => void;
  onShare: () => void;
  onClose: () => void;
}

export function SelectionToolbar({
  selection,
  onHighlight,
  onAddNote,
  onConnect,
  onAddWordToLearn,
  onLookUp,
  onCopy,
  onShare,
  onClose,
}: SelectionToolbarProps) {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selection) return;
    const onPointerDown = (event: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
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
  }, [selection, onClose]);

  let left = 12;
  let top = 76;
  let placedBelow = false;

  if (selection && typeof window !== 'undefined') {
    const estWidth = Math.min(520, window.innerWidth - 20);
    left = Math.max(
      10,
      Math.min(
        window.innerWidth - estWidth - 10,
        selection.rect.left + selection.rect.width / 2 - estWidth / 2,
      ),
    );
    const aboveTop = selection.rect.top - 58;
    if (aboveTop >= 68) {
      top = aboveTop;
      placedBelow = false;
    } else {
      top = Math.min(window.innerHeight - 130, selection.rect.bottom + 10);
      placedBelow = true;
    }
  }

  return (
    <AnimatePresence>
      {selection && (
        <motion.div
          ref={barRef}
          id="selection-toolbar"
          className={styles.selectionToolbar}
          role="toolbar"
          aria-label="Selection actions"
          style={{left: `${left}px`, top: `${top}px`}}
          initial={{opacity: 0, scale: 0.96, y: placedBelow ? -6 : 6}}
          animate={{opacity: 1, scale: 1, y: 0}}
          exit={{opacity: 0, scale: 0.96}}
          transition={{duration: 0.14, ease: 'easeOut'}}
        >
          <div className={styles.swatchGroup} role="group" aria-label="Highlight color">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={styles.swatchBtn}
                aria-label={`Highlight ${c.label}`}
                title={`Highlight ${c.label}`}
                data-color={c.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onHighlight(c.id)}
              >
                <span className={styles.swatchDot} style={{backgroundColor: c.hex}} />
              </button>
            ))}
          </div>

          <span className={styles.toolbarDivider} aria-hidden="true" />

          <button
            type="button"
            className={styles.toolbarBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onAddNote}
          >
            <MessageSquarePlus size={15} strokeWidth={1.75} />
            <span>Note</span>
          </button>

          <button
            type="button"
            className={styles.toolbarBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onConnect}
          >
            <Link2 size={15} strokeWidth={1.75} />
            <span>Connect</span>
          </button>

          <button
            type="button"
            className={styles.toolbarBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onAddWordToLearn}
          >
            <BookOpen size={15} strokeWidth={1.75} />
            <span>Word</span>
          </button>

          {selection.firstWord && (
            <button
              type="button"
              className={styles.toolbarBtn}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onLookUp}
            >
              <Search size={15} strokeWidth={1.75} />
              <span>Look up</span>
            </button>
          )}

          <button
            type="button"
            className={styles.toolbarBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onCopy}
          >
            <Copy size={15} strokeWidth={1.75} />
            <span>Copy</span>
          </button>

          <button
            type="button"
            className={styles.toolbarBtn}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onShare}
          >
            <Share2 size={15} strokeWidth={1.75} />
            <span>Share</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
