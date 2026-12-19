import {BookmarkPlus, Loader2} from 'lucide-react';
import {useEffect, useState} from 'react';
import {lookUpWord} from '../../lib/network';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, Sheet} from '../../ui';
import styles from './ReaderPage.module.css';

interface AddWordSheetProps {
  open: boolean;
  initialTerm: string;
  initialContext: string;
  bookId?: string;
  chapter?: number;
  onClose: () => void;
  onSaved?: (term: string) => void;
}

export function AddWordSheet({
  open,
  initialTerm,
  initialContext,
  bookId,
  chapter,
  onClose,
  onSaved,
}: AddWordSheetProps) {
  const addWord = useShelfStore((s) => s.addWord);
  const [term, setTerm] = useState(initialTerm);
  const [meaning, setMeaning] = useState('');
  const [context, setContext] = useState(initialContext);
  const [loadingMeaning, setLoadingMeaning] = useState(false);

  useEffect(() => {
    if (!open) return;
    const clean = initialTerm.trim();
    setTerm(clean);
    setContext(initialContext.trim());
    setMeaning('');

    if (!clean) return;
    let cancelled = false;
    setLoadingMeaning(true);
    lookUpWord(clean)
      .then((senses) => {
        if (cancelled) return;
        if (senses.length > 0) {
          const text = senses
            .slice(0, 2)
            .map((s) => `(${s.partOfSpeech.toLowerCase()}) ${s.definition}`)
            .join(' · ');
          setMeaning(text);
        }
      })
      .catch(() => {
        /* Offline or missing entry: user can type meaning manually. */
      })
      .finally(() => {
        if (!cancelled) setLoadingMeaning(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initialTerm, initialContext]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTerm = term.trim();
    if (!cleanTerm) return;
    await addWord({
      term: cleanTerm,
      kind: cleanTerm.includes(' ') ? 'Expression' : 'Word',
      meaning: meaning.trim() || 'Saved while reading',
      context: context.trim() || undefined,
      bookId,
      chapter,
    });
    onSaved?.(cleanTerm);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add word to learn"
      id="add-word-sheet"
      desktopMode="modal"
    >
      <form className={styles.sheetForm} onSubmit={(e) => void handleSubmit(e)}>
        <label className={styles.fieldLabel}>
          <span>Word or expression</span>
          <input
            type="text"
            className="input"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="e.g. serendipity"
            required
          />
        </label>

        <label className={styles.fieldLabel}>
          <span className={styles.labelRow}>
            <span>Meaning</span>
            {loadingMeaning && (
              <span className={styles.lookupHint}>
                <Loader2 size={13} className={styles.spinIcon} /> Looking up Wiktionary...
              </span>
            )}
          </span>
          <textarea
            className={styles.noteTextarea}
            rows={3}
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            placeholder="Editable definition or translation..."
          />
        </label>

        <label className={styles.fieldLabel}>
          <span>Sentence context</span>
          <textarea
            className={styles.noteTextarea}
            rows={2}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Sentence where you saw this word"
          />
        </label>

        <div className={styles.sheetFormActions}>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!term.trim()}
            leftIcon={<BookmarkPlus size={16} strokeWidth={1.75} />}
          >
            Save to word bank
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
