import {Check, RotateCcw} from 'lucide-react';
import {useEffect, useState} from 'react';
import {getDueWords, WordBankEntry} from '../../lib/habit';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, Pill, Sheet} from '../../ui';
import styles from './TodayPage.module.css';

interface FlashcardsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function FlashcardsDialog({open, onClose}: FlashcardsDialogProps) {
  const words = useShelfStore((s) => s.habit.words);
  const reviewWord = useShelfStore((s) => s.reviewWord);

  const [queue, setQueue] = useState<WordBankEntry[]>([]);
  const [index, setIndex] = useState(0);
  const [known, setKnown] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (open) {
      const due = getDueWords(words);
      const initialQueue = due.length
        ? due
        : [...words].sort(() => Math.random() - 0.5).slice(0, 10);
      setQueue(initialQueue);
      setIndex(0);
      setKnown(0);
      setFlipped(false);
    }
    // Intentionally snapshot queue only when dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentWord = queue[index];
  const isDone = index >= queue.length;

  const handleAnswer = async (knewIt: boolean) => {
    if (!currentWord) return;
    await reviewWord(currentWord.term, knewIt);
    if (knewIt) setKnown((k) => k + 1);
    setFlipped(false);
    setIndex((i) => i + 1);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isDone ? 'Done!' : `Card ${index + 1} of ${queue.length}`}
      id="cards-dialog"
      desktopMode="modal"
    >
      <div className={styles.sheetStack}>
        {isDone ? (
          <div className={styles.flashBox}>
            <Pill tone="accent">
              {known} of {queue.length} remembered
            </Pill>
            <p className={styles.flashMeaning}>
              Words stick when you see them again, so they will come back at the right time.
            </p>
            <Button variant="primary" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <>
            <div className={styles.flashBox}>
              <Pill tone="neutral">{currentWord.kind || 'Word'}</Pill>
              <h3 className={styles.flashTerm}>{currentWord.term}</h3>
              {flipped && (
                <>
                  <p className={styles.flashMeaning}>{currentWord.meaning || ''}</p>
                  {currentWord.context && (
                    <p className={styles.flashContext}>
                      <em>&ldquo;{currentWord.context}&rdquo;</em>
                    </p>
                  )}
                </>
              )}
            </div>

            <div className={styles.sheetActions} style={{justifyContent: 'center'}}>
              {!flipped ? (
                <Button variant="primary" size="lg" onClick={() => setFlipped(true)}>
                  Show meaning
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    size="lg"
                    leftIcon={<RotateCcw size={18} strokeWidth={1.75} />}
                    onClick={() => void handleAnswer(false)}
                  >
                    Still learning
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    leftIcon={<Check size={18} strokeWidth={1.75} />}
                    onClick={() => void handleAnswer(true)}
                  >
                    Knew it
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
