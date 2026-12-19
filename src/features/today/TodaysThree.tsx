import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Calendar,
  Check,
  ExternalLink,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {CATALOG, relatedBook} from '../../data/catalog';
import {WOW} from '../../data/expressions';
import {dayOfYear, offlineFacts, yearLabel, yearsAgo} from '../../lib/habit';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, Pill, SectionHeader, Sheet} from '../../ui';
import styles from './TodayPage.module.css';

type ActiveTile = null | 'expression' | 'quiz' | 'history';

export function TodaysThree() {
  const [activeTile, setActiveTile] = useState<ActiveTile>(null);
  const [wowOffset, setWowOffset] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const words = useShelfStore((s) => s.habit.words);
  const addWord = useShelfStore((s) => s.addWord);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const quizState = useShelfStore((s) => s.quizState);
  const run = useShelfStore((s) => s.habit.quiz.run);
  const ensureQuizQuestion = useShelfStore((s) => s.ensureQuizQuestion);
  const answerQuiz = useShelfStore((s) => s.answerQuiz);
  const nextQuizQuestion = useShelfStore((s) => s.nextQuizQuestion);
  const liveFacts = useShelfStore((s) => s.liveFacts);

  useEffect(() => {
    ensureQuizQuestion();
  }, [ensureQuizQuestion]);

  const entry = WOW[(dayOfYear() + wowOffset) % WOW.length];
  const saved = words.some((w) => w.term.toLowerCase() === entry.term.toLowerCase());
  const sourceBook = entry.bookPath ? CATALOG.find((b) => b.path === entry.bookPath) : undefined;

  const facts = liveFacts?.length ? liveFacts : offlineFacts();
  const topFact = facts[0];
  const topRelated = topFact ? relatedBook(`${topFact.text} ${topFact.topic || ''}`) : null;

  const quizRight = quizState && quizState.answered !== null && quizState.answered === quizState.fact.year;

  return (
    <section aria-label="Today's three">
      <SectionHeader title="Today's three" subtitle="Tap a card to learn, test, or explore." />

      <div className={styles.threeGrid} id="todays-three">
        <button
          type="button"
          id="tile-expression"
          className={styles.tileBtn}
          onClick={() => setActiveTile('expression')}
        >
          <div className={styles.tileTop}>
            <span className={styles.tileLabel}>
              <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
              {entry.kind === 'Word' ? 'Word origin' : 'Expression'}
            </span>
            {saved && <Pill tone="accent">Saved</Pill>}
          </div>
          <div className={styles.tileTitle}>{entry.term}</div>
          <p className={styles.tileTeaser}>{entry.meaning}</p>
        </button>

        <button
          type="button"
          id="tile-quiz"
          className={styles.tileBtn}
          onClick={() => setActiveTile('quiz')}
        >
          <div className={styles.tileTop}>
            <span className={styles.tileLabel}>
              <HelpCircle size={14} strokeWidth={1.75} aria-hidden="true" />
              Guess the year
            </span>
            {run > 0 && <Pill tone="accent">{run} streak</Pill>}
          </div>
          <div className={styles.tileTitle}>
            {quizState?.answered !== null && quizState ? yearLabel(quizState.fact.year) : 'When did this happen?'}
          </div>
          <p className={styles.tileTeaser}>
            {quizState ? (quizState.answered === null ? quizState.masked : quizState.fact.text) : 'Loading question...'}
          </p>
        </button>

        <button
          type="button"
          id="tile-history"
          className={styles.tileBtn}
          onClick={() => setActiveTile('history')}
        >
          <div className={styles.tileTop}>
            <span className={styles.tileLabel}>
              <Calendar size={14} strokeWidth={1.75} aria-hidden="true" />
              History
            </span>
            {topFact && <Pill tone="neutral">{yearLabel(topFact.year)}</Pill>}
          </div>
          <div className={styles.tileTitle}>
            {topFact ? `${yearsAgo(topFact.year).toLocaleString()} years ago` : 'On this day'}
          </div>
          <p className={styles.tileTeaser}>{topFact?.text || 'Loading history fact...'}</p>
        </button>
      </div>

      {/* Expression Sheet */}
      <Sheet
        open={activeTile === 'expression'}
        onClose={() => setActiveTile(null)}
        title={entry.kind === 'Word' ? 'Word origin of the day' : 'Expression of the day'}
        id="wow"
        desktopMode="modal"
      >
        <div className={styles.sheetStack}>
          <h3 className="type-h1">{entry.term}</h3>
          <p className="type-body" style={{margin: 0}}>
            {entry.meaning}
          </p>

          {revealed && (
            <div className={styles.revealBox}>
              <p className="type-body" style={{margin: 0}}>
                {entry.origin}
              </p>
              <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
                <strong>Use it like: </strong>
                <em>{entry.example}</em>
              </p>
            </div>
          )}

          <div className={styles.sheetActions}>
            {!revealed ? (
              <Button variant="primary" onClick={() => setRevealed(true)}>
                Where does it come from?
              </Button>
            ) : (
              <Button
                variant={saved ? 'secondary' : 'primary'}
                disabled={saved}
                leftIcon={
                  saved ? (
                    <BookmarkCheck size={18} strokeWidth={1.75} />
                  ) : (
                    <BookmarkPlus size={18} strokeWidth={1.75} />
                  )
                }
                onClick={() =>
                  void addWord({
                    term: entry.term,
                    kind: entry.kind,
                    meaning: entry.meaning,
                    origin: entry.origin,
                    context: entry.example,
                  })
                }
              >
                {saved ? 'In your word bank' : 'Save to word bank'}
              </Button>
            )}

            <Button
              variant="secondary"
              onClick={() => {
                setWowOffset((n) => n + 1);
                setRevealed(false);
              }}
            >
              Another one
            </Button>

            {sourceBook && (
              <Button
                variant="ghost"
                leftIcon={<BookOpen size={18} strokeWidth={1.75} />}
                onClick={() => {
                  setActiveTile(null);
                  openBookSheet(sourceBook);
                }}
              >
                Read the source
              </Button>
            )}
          </div>
        </div>
      </Sheet>

      {/* Quiz Sheet */}
      <Sheet
        open={activeTile === 'quiz'}
        onClose={() => setActiveTile(null)}
        title={run > 1 ? `Guess the year · ${run} in a row` : 'Guess the year'}
        id="quiz"
        desktopMode="modal"
      >
        {quizState && (
          <div className={styles.sheetStack}>
            <p className={styles.quizText}>
              {quizState.answered === null ? quizState.masked : quizState.fact.text}
            </p>

            <div className={styles.quizOptions}>
              {quizState.choices.map((year) => {
                let extraClass = '';
                if (quizState.answered !== null) {
                  if (year === quizState.fact.year) extraClass = styles.quizRight;
                  else if (year === quizState.answered) extraClass = styles.quizWrong;
                }
                return (
                  <button
                    key={year}
                    type="button"
                    className={[styles.quizOption, extraClass].filter(Boolean).join(' ')}
                    disabled={quizState.answered !== null}
                    onClick={() => void answerQuiz(year)}
                  >
                    {yearLabel(year)}
                  </button>
                );
              })}
            </div>

            {quizState.answered !== null && (
              <div className={styles.sheetStack}>
                <p className="type-body" style={{margin: 0}}>
                  {quizRight ? (
                    <>
                      <Check
                        size={16}
                        strokeWidth={2.5}
                        style={{verticalAlign: '-2px', marginRight: 6, color: 'var(--accent)'}}
                      />
                      {run >= 3 ? `Big brain. ${run} in a row!` : 'Correct! You know your history.'}
                    </>
                  ) : (
                    `Not quite. It was ${yearLabel(quizState.fact.year)}. Now you know.`
                  )}
                </p>
                <div className={styles.sheetActions}>
                  <Button
                    variant="primary"
                    rightIcon={<ArrowRight size={18} strokeWidth={1.75} />}
                    onClick={nextQuizQuestion}
                  >
                    Next question
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>

      {/* History Highlight Sheet */}
      <Sheet
        open={activeTile === 'history'}
        onClose={() => setActiveTile(null)}
        title={topFact ? `${yearLabel(topFact.year)} · ${yearsAgo(topFact.year).toLocaleString()} years ago` : 'History highlight'}
        id="history-sheet"
        desktopMode="modal"
      >
        {topFact && (
          <div className={styles.sheetStack}>
            <p className="type-body" style={{margin: 0}}>
              {topFact.text}
            </p>
            <div className={styles.sheetActions}>
              {topFact.link && (
                <Button
                  variant="secondary"
                  rightIcon={<ExternalLink size={16} strokeWidth={1.75} />}
                  onClick={() => window.open(topFact.link, '_blank', 'noopener,noreferrer')}
                >
                  Rabbit hole
                </Button>
              )}
              {topRelated && (
                <Button
                  variant="primary"
                  leftIcon={<BookOpen size={18} strokeWidth={1.75} />}
                  onClick={() => {
                    setActiveTile(null);
                    openBookSheet(topRelated);
                  }}
                >
                  Read: {topRelated.title.split(':')[0]}
                </Button>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
