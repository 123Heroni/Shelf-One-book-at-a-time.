import {
  ArrowLeft,
  BarChart2,
  BookOpen,
  CheckCircle2,
  NotebookPen,
} from 'lucide-react';
import {useMemo} from 'react';
import {useNavigate, useParams, useSearchParams} from 'react-router-dom';
import {getCoverUrl} from '../../lib/coverCache';
import {computeBookStats, formatDurationCompact} from '../../lib/sessionStats';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover, Button, PageTransition, Pill, SectionHeader} from '../../ui';
import {RippleNotebookView} from '../notebook/RippleNotebookView';
import styles from './BookDetailPage.module.css';

function formatShortDate(ms: number | null): string {
  if (!ms) return 'Not yet';
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function BookDetailPage() {
  const {id: rawId} = useParams();
  const id = rawId ? decodeURIComponent(rawId) : '';
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'notes' ? 'notes' : 'overview';

  const initialized = useShelfStore((s) => s.initialized);
  const files = useShelfStore((s) => s.files);
  const notebooks = useShelfStore((s) => s.notebooks);
  const threads = useShelfStore((s) => s.threads);
  const ripples = useShelfStore((s) => s.ripples);
  const links = useShelfStore((s) => s.links);
  const sessions = useShelfStore((s) => s.sessions);
  const highlights = useShelfStore((s) => s.highlights);
  const words = useShelfStore((s) => s.words);
  const setBookStatus = useShelfStore((s) => s.setBookStatus);

  const book = files[id];
  const notebook = notebooks[id];

  const bookHighlights = useMemo(
    () => highlights.filter((h) => !h.deletedAt && h.bookId === id),
    [highlights, id],
  );
  const bookThreads = useMemo(
    () => threads.filter((t) => !t.deletedAt && t.bookId === id),
    [threads, id],
  );
  const bookThreadIds = useMemo(() => new Set(bookThreads.map((t) => t.id)), [bookThreads]);
  const bookRipples = useMemo(
    () => ripples.filter((r) => !r.deletedAt && bookThreadIds.has(r.threadId)),
    [ripples, bookThreadIds],
  );
  const bookLinks = useMemo(
    () =>
      links.filter(
        (l) => !l.deletedAt && bookThreadIds.has(l.fromThreadId) && bookThreadIds.has(l.toThreadId),
      ),
    [links, bookThreadIds],
  );
  const bookWords = useMemo(
    () => words.filter((w) => !w.deletedAt && w.bookId === id),
    [words, id],
  );

  const stats = useMemo(() => {
    const target =
      book ||
      ({
        id,
        file: new File([], ''),
        kind: 'Books',
        title: notebook?.title || 'Removed book',
        added: notebook?.createdAt || Date.now(),
        saved: false,
      } as const);
    return computeBookStats({
      book: target,
      sessions,
      allSessions: sessions,
      highlights: bookHighlights,
      words: bookWords,
    });
  }, [book, bookHighlights, bookWords, id, notebook, sessions]);

  if (!initialized) {
    return (
      <PageTransition>
        <main className="container page-stack">
          <p className="type-body">Loading book details...</p>
        </main>
      </PageTransition>
    );
  }

  if (!book && !notebook && bookThreads.length === 0) {
    return (
      <PageTransition>
        <main className="container page-stack">
          <Button
            variant="ghost"
            leftIcon={<ArrowLeft size={18} strokeWidth={1.75} />}
            onClick={() => navigate('/library')}
          >
            Back to library
          </Button>
          <h1 className="type-h1">Book not found</h1>
          <p className="type-body" style={{color: 'var(--muted)'}}>
            This book and its notes are not in your local library.
          </p>
        </main>
      </PageTransition>
    );
  }

  const displayTitle = book?.title || notebook?.title || 'Untitled book';
  const coverUrl = book ? getCoverUrl(book) : undefined;
  const isFinished = book?.status === 'finished';
  const isAbandoned = book?.status === 'abandoned';

  return (
    <PageTransition>
      <main id="book-detail" className="container page-stack">
        <div className={styles.backRow}>
          <Button
            variant="ghost"
            leftIcon={<ArrowLeft size={18} strokeWidth={1.75} />}
            onClick={() => navigate('/library')}
          >
            Library
          </Button>

          <div className={styles.tabs} role="tablist" aria-label="Book views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              className={[styles.tabBtn, activeTab === 'overview' ? styles.tabBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => setSearchParams({}, {replace: true})}
            >
              <BarChart2 size={15} strokeWidth={1.75} />
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              className={[styles.tabBtn, activeTab === 'notes' ? styles.tabBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => setSearchParams({tab: 'notes'}, {replace: true})}
            >
              <NotebookPen size={15} strokeWidth={1.75} />
              Notebook
            </button>
          </div>
        </div>

        <section className={styles.hero} aria-label="Book overview">
          <div className={styles.coverBox}>
            {book ? (
              <BookCover src={coverUrl} title={displayTitle} author={book.author} />
            ) : (
              <div className={styles.removedCover}>
                <NotebookPen size={24} strokeWidth={1.75} />
                <span>File removed, notes kept</span>
              </div>
            )}
          </div>

          <div className={styles.heroInfo}>
            <div className={styles.titleLine}>
              <h1 className="type-h1">{displayTitle}</h1>
              {book && (
                <Pill tone={isFinished ? 'accent' : 'neutral'}>
                  {isFinished ? 'Finished' : isAbandoned ? 'Paused' : 'Reading'}
                </Pill>
              )}
              {!book && <Pill tone="neutral">Notes archived</Pill>}
            </div>

            {book?.author && <p className={styles.heroMeta}>By {book.author}</p>}

            <div className={styles.heroActions}>
              {book && (
                <Button
                  variant="primary"
                  leftIcon={<BookOpen size={17} strokeWidth={1.75} />}
                  onClick={() => navigate(`/read/${encodeURIComponent(book.id)}`)}
                >
                  {stats.progress > 0 ? 'Continue reading' : 'Start reading'}
                </Button>
              )}
              {book && (
                <Button
                  variant="secondary"
                  leftIcon={<CheckCircle2 size={17} strokeWidth={1.75} />}
                  onClick={() => void setBookStatus(book.id, isFinished ? 'reading' : 'finished')}
                >
                  {isFinished ? 'Mark as reading' : 'Mark as finished'}
                </Button>
              )}
              {book && !isFinished && (
                <Button
                  variant="ghost"
                  onClick={() => void setBookStatus(book.id, isAbandoned ? 'reading' : 'abandoned')}
                >
                  {isAbandoned ? 'Resume to active' : 'Pause book'}
                </Button>
              )}
            </div>
          </div>
        </section>

        {activeTab === 'notes' ? (
          <RippleNotebookView
            bookId={id}
            bookTitle={displayTitle}
            author={book?.author}
            book={book}
            notebook={notebook}
            threads={bookThreads}
            ripples={bookRipples}
            links={bookLinks}
            words={bookWords}
            sessions={sessions}
          />
        ) : (
          <>
            <section className={styles.sectionList} aria-label="Reading statistics">
              <SectionHeader title="Reading progress" />
              <div className={styles.statsGrid}>
                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Time spent</span>
                  <span className={styles.statValue} id="stat-time-spent">
                    {formatDurationCompact(stats.totalSeconds)}
                  </span>
                  <span className={styles.statSub}>
                    {stats.sessionsCount} {stats.sessionsCount === 1 ? 'session' : 'sessions'}
                  </span>
                </div>

                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Progress</span>
                  <span className={styles.statValue}>{Math.round(stats.progress * 100)}%</span>
                  <span className={styles.statSub}>
                    {stats.estimatedMinutesLeft !== null
                      ? stats.estimatedMinutesLeft === 0
                        ? 'Completed'
                        : `${formatDurationCompact(stats.estimatedMinutesLeft * 60)} left (~${stats.userWpm} wpm)`
                      : 'Open to track pace'}
                  </span>
                </div>

                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Days read</span>
                  <span className={styles.statValue}>{stats.daysRead}</span>
                  <span className={styles.statSub}>
                    Avg {formatDurationCompact(stats.averageSessionSeconds)} / session
                  </span>
                </div>

                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Statements & ripples</span>
                  <span className={styles.statValue}>
                    {bookThreads.length}
                  </span>
                  <span className={styles.statSub}>
                    {bookRipples.length} ripples · {bookLinks.length} links
                  </span>
                </div>

                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Words saved</span>
                  <span className={styles.statValue}>{stats.wordsAddedCount}</span>
                  <span className={styles.statSub}>{stats.wordsMasteredCount} mastered</span>
                </div>

                <div className={styles.statCard}>
                  <span className={styles.statLabel}>Started</span>
                  <span className={styles.statValue} style={{fontSize: 18}}>
                    {formatShortDate(stats.startedAt)}
                  </span>
                  <span className={styles.statSub}>
                    Last read {formatShortDate(stats.lastReadAt)}
                  </span>
                </div>
              </div>
            </section>

            <section className={styles.sectionList} aria-label="Highlights and notes from this book">
              <SectionHeader
                title="Highlights & ripples"
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(`/book/${encodeURIComponent(id)}/notes`)}
                  >
                    Open notebook
                  </Button>
                }
              />
              {bookHighlights.length === 0 ? (
                <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
                  No highlights or sentence notes yet. Select text while reading to save one.
                </p>
              ) : (
                <div className={styles.quoteList}>
                  {bookHighlights.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className={styles.quoteCard}
                      disabled={!book}
                      onClick={() => {
                        if (!book) return;
                        navigate(
                          `/read/${encodeURIComponent(book.id)}?chapter=${h.chapter}&highlight=${encodeURIComponent(h.id)}`,
                        );
                      }}
                    >
                      <p className={styles.quoteText}>&ldquo;{h.quote.trim()}&rdquo;</p>
                      {h.note && <p className={styles.quoteNote}>{h.note}</p>}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {bookWords.length > 0 && (
              <section className={styles.sectionList} aria-label="Words from this book">
                <SectionHeader
                  title="Words learned"
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/library?tab=words&book=${encodeURIComponent(id)}`)}
                    >
                      Manage words
                    </Button>
                  }
                />
                <div className={styles.wordRow}>
                  {bookWords.map((w) => (
                    <span key={w.id} className={styles.wordChip}>
                      <strong>{w.term}</strong>
                      {w.status === 'mastered' && <Pill tone="accent">Mastered</Pill>}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </PageTransition>
  );
}
