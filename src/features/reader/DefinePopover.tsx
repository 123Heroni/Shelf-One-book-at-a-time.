import {BookmarkCheck, BookmarkPlus} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {lookUpWord, WiktionarySense} from '../../lib/network';
import {useShelfStore} from '../../store/useShelfStore';
import {Button} from '../../ui';
import styles from './ReaderPage.module.css';

interface DefinePopoverProps {
  paperRef: React.RefObject<HTMLDivElement | null>;
  bookId?: string;
  chapter?: number;
  externalRequest?: {word: string; context: string; rect: DOMRect; nonce: number} | null;
  onOpenSelectionActions?: () => void;
}

interface PopState {
  word: string;
  context: string;
  left: number;
  top: number;
  placedBelow: boolean;
  loading: boolean;
  senses: WiktionarySense[];
  error: boolean;
}

function contextFor(word: string, node: Element | null): string {
  const text = (node?.closest('p, li, blockquote, td, dd')?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentence =
    text
      .split(/(?<=[.!?])\s+/)
      .find((part) => part.toLowerCase().includes(word.toLowerCase())) || '';
  return sentence.length > 180 ? `${sentence.slice(0, 177)}...` : sentence;
}

export function DefinePopover({
  paperRef,
  bookId,
  chapter,
  externalRequest,
  onOpenSelectionActions,
}: DefinePopoverProps) {
  const words = useShelfStore((s) => s.habit.words);
  const addWord = useShelfStore((s) => s.addWord);
  const [pop, setPop] = useState<PopState | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const activeWordRef = useRef<string>('');
  const selectionTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const hide = useCallback(() => {
    activeWordRef.current = '';
    setPop(null);
  }, []);

  const openLookupFor = useCallback((word: string, context: string, rect: DOMRect) => {
    activeWordRef.current = word;
    const width = Math.min(340, window.innerWidth * 0.9);
    const left = Math.max(
      10,
      Math.min(window.innerWidth - width - 10, rect.left + rect.width / 2 - width / 2),
    );
    const below = rect.bottom + 12;
    const placedBelow = below + 220 <= window.innerHeight;
    const rawTop = placedBelow ? below : rect.top - 230;
    const top = Math.max(10, Math.min(window.innerHeight - 220, rawTop));

    setPop({
      word,
      context,
      left,
      top,
      placedBelow,
      loading: true,
      senses: [],
      error: false,
    });

    lookUpWord(word)
      .then((senses) => {
        if (activeWordRef.current !== word) return;
        setPop((prev) => (prev ? {...prev, loading: false, senses, error: false} : null));
      })
      .catch(() => {
        if (activeWordRef.current !== word) return;
        setPop((prev) => (prev ? {...prev, loading: false, senses: [], error: true} : null));
      });
  }, []);

  useEffect(() => {
    if (!externalRequest) return;
    openLookupFor(externalRequest.word, externalRequest.context, externalRequest.rect);
  }, [externalRequest, openLookupFor]);

  const checkSelection = useCallback(() => {
    const selection = window.getSelection();
    const raw = selection?.toString().trim().replace(/[’']s$/, '') ?? '';
    if (!raw || !/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ’'-]{1,29}$/.test(raw) || !selection?.rangeCount) return;

    const range = selection.getRangeAt(0);
    if (!paperRef.current?.contains(range.commonAncestorContainer)) return;
    if (raw === activeWordRef.current) return;

    const rect = range.getBoundingClientRect();
    const startEl =
      range.startContainer instanceof Element
        ? range.startContainer
        : range.startContainer.parentElement;
    const context = contextFor(raw, startEl);
    openLookupFor(raw, context, rect);
  }, [openLookupFor, paperRef]);

  useEffect(() => {
    const onMouseUp = (event: MouseEvent) => {
      if (popRef.current?.contains(event.target as Node)) return;
      setTimeout(checkSelection, 10);
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (popRef.current?.contains(event.target as Node)) return;
      setTimeout(checkSelection, 350);
    };
    const onSelectionChange = () => {
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
        clearTimeout(selectionTimerRef.current);
        selectionTimerRef.current = setTimeout(checkSelection, 600);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (activeWordRef.current && !popRef.current?.contains(event.target as Node)) {
        hide();
      }
    };
    const onScroll = () => {
      if (activeWordRef.current) hide();
    };

    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, {passive: true});

    return () => {
      clearTimeout(selectionTimerRef.current);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [checkSelection, hide]);

  const isSaved = pop
    ? words.some(
        (entry) =>
          entry.term.toLowerCase() === pop.word.toLowerCase() &&
          (entry.bookId || '') === (bookId || ''),
      )
    : false;

  return (
    <AnimatePresence>
      {pop && (
        <motion.div
          ref={popRef}
          id="define"
          className={styles.definePop}
          role="dialog"
          aria-label="Word meaning"
          style={{left: `${pop.left}px`, top: `${pop.top}px`}}
          initial={{opacity: 0, scale: 0.96, y: pop.placedBelow ? -6 : 6}}
          animate={{opacity: 1, scale: 1, y: 0}}
          exit={{opacity: 0, scale: 0.96}}
          transition={{duration: 0.16, ease: 'easeOut'}}
        >
          <span
            className={pop.placedBelow ? styles.defineArrowTop : styles.defineArrowBottom}
            aria-hidden="true"
          />
          <h4 className={styles.defineTitle}>{pop.word}</h4>
          {pop.loading ? (
            <p className="type-small" style={{color: 'var(--muted)', margin: '6px 0 0'}}>
              Looking it up...
            </p>
          ) : pop.error ? (
            <>
              <p className="type-small" style={{margin: '6px 0 0'}}>
                You seem to be offline, so the dictionary is unavailable. Try again when connected.
              </p>
              <div className={styles.defineActions}>
                <Button variant="secondary" onClick={hide}>
                  Close
                </Button>
              </div>
            </>
          ) : (
            <>
              {pop.senses.length ? (
                <ol className={styles.defineList}>
                  {pop.senses.map((sense, idx) => (
                    <li key={idx}>
                      <em>{sense.partOfSpeech.toLowerCase()} </em>
                      {sense.definition}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="type-small" style={{color: 'var(--muted)', margin: '6px 0 0'}}>
                  No dictionary entry found for this word.
                </p>
              )}
              <div className={styles.defineActions}>
                <Button
                  variant="primary"
                  disabled={isSaved || !pop.senses.length}
                  leftIcon={
                    isSaved ? (
                      <BookmarkCheck size={16} strokeWidth={1.75} />
                    ) : (
                      <BookmarkPlus size={16} strokeWidth={1.75} />
                    )
                  }
                  onClick={() => {
                    const meaning = pop.senses
                      .map((s) => `(${s.partOfSpeech.toLowerCase()}) ${s.definition}`)
                      .slice(0, 2)
                      .join(' · ');
                    void addWord({
                      term: pop.word,
                      kind: 'Word',
                      meaning,
                      context: pop.context,
                      bookId,
                      chapter,
                    });
                  }}
                >
                  {isSaved ? 'In word bank' : 'Save word'}
                </Button>
                {onOpenSelectionActions && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      hide();
                      onOpenSelectionActions();
                    }}
                  >
                    Highlight
                  </Button>
                )}
                <Button variant="ghost" onClick={hide}>
                  Close
                </Button>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
