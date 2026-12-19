import {ArrowLeft, BarChart2, BookOpen, NotebookPen} from 'lucide-react';
import {useMemo} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {getCoverUrl} from '../../lib/coverCache';
import {formatDurationCompact} from '../../lib/sessionStats';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover, Button, PageTransition, Pill} from '../../ui';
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

export function BookNotebookPage() {
  const {id: rawId} = useParams();
  const id = rawId ? decodeURIComponent(rawId) : '';
  const navigate = useNavigate();

  const initialized = useShelfStore((s) => s.initialized);
  const files = useShelfStore((s) => s.files);
  const notebooks = useShelfStore((s) => s.notebooks);
  const threads = useShelfStore((s) => s.threads);
  const ripples = useShelfStore((s) => s.ripples);
  const links = useShelfStore((s) => s.links);
  const words = useShelfStore((s) => s.words);
  const sessions = useShelfStore((s) => s.sessions);

  const book = files[id];
  const notebook = notebooks[id];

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
  const bookSessions = useMemo(
    () => sessions.filter((s) => !s.deletedAt && s.bookId === id),
    [sessions, id],
  );

  const timeSpentSeconds = useMemo(
    () => bookSessions.reduce((acc, s) => acc + s.activeSeconds, 0),
    [bookSessions],
  );

  const startedAt = useMemo(() => {
    const starts = bookSessions.map((s) => s.start);
    if (book?.added) starts.push(book.added);
    if (notebook?.createdAt) starts.push(notebook.createdAt);
    return starts.length ? Math.min(...starts) : null;
  }, [bookSessions, book?.added, notebook?.createdAt]);

  const lastReadAt = useMemo(() => {
    const ends = bookSessions.map((s) => s.end);
    if (book?.lastRead) ends.push(book.lastRead);
    if (notebook?.updatedAt) ends.push(notebook.updatedAt);
    return ends.length ? Math.max(...ends) : null;
  }, [bookSessions, book?.lastRead, notebook?.updatedAt]);

  if (!initialized) {
    return (
      <PageTransition>
        <main className="container page-stack">
          <p className="type-body">Opening notebook...</p>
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
            onClick={() => navigate('/library?tab=notes')}
          >
            Back to notes
          </Button>
          <h1 className="type-h1">Notebook not found</h1>
          <p className="type-body" style={{color: 'var(--muted)'}}>
            No notes or highlights were found for this book.
          </p>
        </main>
      </PageTransition>
    );
  }

  const displayTitle = book?.title || notebook?.title || 'Untitled book';
  const coverUrl = book ? getCoverUrl(book) : undefined;

  return (
    <PageTransition>
      <main id="book-notebook-page" className="container page-stack">
        <div className={styles.backRow}>
          <Button
            variant="ghost"
            leftIcon={<ArrowLeft size={18} strokeWidth={1.75} />}
            onClick={() => navigate(book ? `/book/${encodeURIComponent(id)}` : '/library?tab=notes')}
          >
            {book ? 'Book overview' : 'All notes'}
          </Button>

          <div style={{display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap'}}>
            {book && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<BarChart2 size={15} strokeWidth={1.75} />}
                onClick={() => navigate(`/book/${encodeURIComponent(id)}`)}
              >
                Book stats
              </Button>
            )}
            {book && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<BookOpen size={15} strokeWidth={1.75} />}
                onClick={() => navigate(`/read/${encodeURIComponent(book.id)}`)}
              >
                Read book
              </Button>
            )}
          </div>
        </div>

        <section className={styles.hero} aria-label="Notebook book summary">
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
              <Pill tone="accent">Ripple Notebook</Pill>
              {!book && <Pill tone="neutral">Book removed</Pill>}
            </div>

            {book?.author && <p className={styles.heroMeta}>By {book.author}</p>}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px 20px',
                fontSize: '13px',
                color: 'var(--muted)',
              }}
            >
              <span>
                <strong style={{color: 'var(--text)'}}>{bookThreads.length}</strong>{' '}
                {bookThreads.length === 1 ? 'statement' : 'statements'}
              </span>
              <span>
                <strong style={{color: 'var(--text)'}}>{bookRipples.length}</strong>{' '}
                {bookRipples.length === 1 ? 'ripple' : 'ripples'}
              </span>
              <span>
                <strong style={{color: 'var(--text)'}}>{bookLinks.length}</strong>{' '}
                {bookLinks.length === 1 ? 'connection' : 'connections'}
              </span>
              <span>
                <strong style={{color: 'var(--text)'}}>{bookWords.length}</strong>{' '}
                {bookWords.length === 1 ? 'word' : 'words'}
              </span>
              {timeSpentSeconds > 0 && (
                <span>
                  <strong style={{color: 'var(--text)'}}>
                    {formatDurationCompact(timeSpentSeconds)}
                  </strong>{' '}
                  reading
                </span>
              )}
              {startedAt && (
                <span>
                  {formatShortDate(startedAt)}
                  {lastReadAt && formatShortDate(lastReadAt) !== formatShortDate(startedAt)
                    ? ` to ${formatShortDate(lastReadAt)}`
                    : ''}
                </span>
              )}
            </div>
          </div>
        </section>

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
          sessions={bookSessions}
        />
      </main>
    </PageTransition>
  );
}
