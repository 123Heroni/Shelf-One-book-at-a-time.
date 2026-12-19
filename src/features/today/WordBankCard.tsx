import {Brain} from 'lucide-react';
import {useState} from 'react';
import {getDueWords} from '../../lib/habit';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, Card} from '../../ui';
import {FlashcardsDialog} from './FlashcardsDialog';
import styles from './TodayPage.module.css';

export function WordBankCard() {
  const words = useShelfStore((s) => s.habit.words);
  const [cardsOpen, setCardsOpen] = useState(false);

  const total = words.length;
  const due = getDueWords(words).length;

  return (
    <>
      <Card id="bank" aria-label="Word bank">
        <div className={styles.bankBanner}>
          <div className={styles.bankCopy}>
            <span className={styles.bankIcon} aria-hidden="true">
              <Brain size={20} strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="type-h3">Your word bank</h3>
              <p className={styles.bankMeta}>
                {total
                  ? `${total} saved · ${due ? `${due} ready to review` : 'all caught up'}`
                  : 'Save expressions here, or select any word while reading to look it up.'}
              </p>
            </div>
          </div>

          <Button
            variant={due ? 'primary' : 'secondary'}
            disabled={!total}
            onClick={() => setCardsOpen(true)}
          >
            {due ? `Review ${due} now` : 'Practise anyway'}
          </Button>
        </div>
      </Card>

      <FlashcardsDialog open={cardsOpen} onClose={() => setCardsOpen(false)} />
    </>
  );
}
