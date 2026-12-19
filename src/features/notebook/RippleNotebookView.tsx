import {
  ArrowUpDown,
  BookOpen,
  Check,
  Download,
  FileText,
  Link2,
  MessageSquarePlus,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  NotebookRecord,
  RippleRecord,
  SessionRecord,
  ShelfFileRecord,
  ThreadLinkRecord,
  ThreadRecord,
  WordRecord,
} from '../../db/schema';
import {HIGHLIGHT_COLORS} from '../../lib/annotations';
import {
  buildNotebookJson,
  buildNotebookMarkdown,
  buildNotebookText,
  getRippleNotesFilename,
  RippleExportOrder,
  shareOrDownloadTextFile,
  sortThreadsForNotebook,
} from '../../lib/rippleExport';
import {formatDurationCompact} from '../../lib/sessionStats';
import {useShelfStore} from '../../store/useShelfStore';
import {Button} from '../../ui';
import {RippleShareDialog} from '../insights/RippleShareDialog';
import {ConnectThreadSheet} from '../reader/ConnectThreadSheet';
import {NotebookEditor} from './NotebookEditor';
import styles from './RippleNotebookView.module.css';

interface RippleNotebookViewProps {
  bookId: string;
  bookTitle: string;
  author?: string;
  book?: ShelfFileRecord;
  notebook?: NotebookRecord;
  threads: ThreadRecord[];
  ripples: RippleRecord[];
  links: ThreadLinkRecord[];
  words: WordRecord[];
  sessions: SessionRecord[];
}

type NotebookViewTab = 'statement' | 'timeline' | 'connections';

export function RippleNotebookView({
  bookId,
  bookTitle,
  author,
  book,
  notebook,
  threads,
  ripples,
  links,
  words,
  sessions,
}: RippleNotebookViewProps) {
  const navigate = useNavigate();
  const profile = useShelfStore((s) => s.profile);
  const addRipple = useShelfStore((s) => s.addRipple);
  const updateRipple = useShelfStore((s) => s.updateRipple);
  const deleteRipple = useShelfStore((s) => s.deleteRipple);
  const restoreRipple = useShelfStore((s) => s.restoreRipple);
  const createThreadLink = useShelfStore((s) => s.createThreadLink);
  const deleteThreadLink = useShelfStore((s) => s.deleteThreadLink);

  const [viewTab, setViewTab] = useState<NotebookViewTab>('statement');
  const [searchQuery, setSearchQuery] = useState('');
  const [thoughtsPosition, setThoughtsPosition] = useState<'bottom' | 'top'>('bottom');
  const [expandedContextIds, setExpandedContextIds] = useState<string[]>([]);
  const [composingThreadId, setComposingThreadId] = useState<string | null>(null);
  const [composerText, setComposerText] = useState('');
  const [editingRippleId, setEditingRippleId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [connectSourceThread, setConnectSourceThread] = useState<ThreadRecord | null>(null);
  const [shareState, setShareState] = useState<{
    quote: string;
    chapterLabel: string;
    ripples: RippleRecord[];
  } | null>(null);
  const [exportOrder, setExportOrder] = useState<RippleExportOrder>('statement');
  const [includeContextInExport, setIncludeContextInExport] = useState(true);
  const [exportMessage, setExportMessage] = useState('');
  const [undoRippleId, setUndoRippleId] = useState<string | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Manual link builder for Connections tab
  const [linkFromId, setLinkFromId] = useState('');
  const [linkToId, setLinkToId] = useState('');
  const [linkLabel, setLinkLabel] = useState('builds on');

  const sortedThreads = useMemo(() => sortThreadsForNotebook(threads), [threads]);
  const threadById = useMemo(
    () => new Map(sortedThreads.map((t) => [t.id, t])),
    [sortedThreads],
  );
  const threadIds = useMemo(() => new Set(sortedThreads.map((t) => t.id)), [sortedThreads]);

  const activeRipples = useMemo(
    () =>
      ripples
        .filter((r) => !r.deletedAt && threadIds.has(r.threadId))
        .sort((a, b) => a.createdAt - b.createdAt),
    [ripples, threadIds],
  );

  const ripplesByThread = useMemo(() => {
    const map = new Map<string, RippleRecord[]>();
    for (const r of activeRipples) {
      const list = map.get(r.threadId) || [];
      list.push(r);
      map.set(r.threadId, list);
    }
    return map;
  }, [activeRipples]);

  const activeLinks = useMemo(
    () =>
      links
        .filter((l) => !l.deletedAt && threadIds.has(l.fromThreadId) && threadIds.has(l.toThreadId))
        .sort((a, b) => a.createdAt - b.createdAt),
    [links, threadIds],
  );

  const q = searchQuery.trim().toLowerCase();

  const filteredThreads = useMemo(() => {
    if (!q) return sortedThreads;
    return sortedThreads.filter((t) => {
      if (t.anchor.quote.toLowerCase().includes(q)) return true;
      if (t.anchor.chapterLabel.toLowerCase().includes(q)) return true;
      const tRipples = ripplesByThread.get(t.id) || [];
      if (tRipples.some((r) => r.text.toLowerCase().includes(q))) return true;
      return activeLinks.some(
        (l) =>
          (l.fromThreadId === t.id || l.toThreadId === t.id) &&
          (l.label || '').toLowerCase().includes(q),
      );
    });
  }, [sortedThreads, q, ripplesByThread, activeLinks]);

  const filteredTimelineRipples = useMemo(() => {
    if (!q) return activeRipples;
    return activeRipples.filter((r) => {
      if (r.text.toLowerCase().includes(q)) return true;
      const parent = threadById.get(r.threadId);
      return Boolean(parent && parent.anchor.quote.toLowerCase().includes(q));
    });
  }, [activeRipples, q, threadById]);

  const filteredLinks = useMemo(() => {
    if (!q) return activeLinks;
    return activeLinks.filter((l) => {
      if ((l.label || '').toLowerCase().includes(q)) return true;
      const from = threadById.get(l.fromThreadId);
      const to = threadById.get(l.toThreadId);
      return Boolean(
        from?.anchor.quote.toLowerCase().includes(q) || to?.anchor.quote.toLowerCase().includes(q),
      );
    });
  }, [activeLinks, q, threadById]);

  const thoughtsMatchesSearch =
    !q || (notebook?.plainText || '').toLowerCase().includes(q);

  const readDatesLabel = useMemo(() => {
    const bookSessions = sessions.filter((s) => !s.deletedAt && s.bookId === bookId);
    const starts = bookSessions.map((s) => s.start);
    if (book?.added) starts.push(book.added);
    const ends = bookSessions.map((s) => s.end);
    if (book?.lastRead) ends.push(book.lastRead);
    if (starts.length === 0) return undefined;
    const minStart = Math.min(...starts);
    const maxEnd = ends.length > 0 ? Math.max(...ends) : minStart;
    const sLabel = new Date(minStart).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const eLabel = new Date(maxEnd).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return sLabel === eLabel ? `Read ${sLabel}` : `Read ${sLabel} to ${eLabel}`;
  }, [sessions, bookId, book?.added, book?.lastRead]);

  const timeSpentLabel = useMemo(() => {
    const sec = sessions
      .filter((s) => !s.deletedAt && s.bookId === bookId)
      .reduce((acc, s) => acc + s.activeSeconds, 0);
    return sec > 0 ? `${formatDurationCompact(sec)} reading` : undefined;
  }, [sessions, bookId]);

  const handleDeleteRipple = async (rippleId: string) => {
    await deleteRipple(rippleId);
    setUndoRippleId(rippleId);
    clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      setUndoRippleId((cur) => (cur === rippleId ? null : cur));
    }, 6000);
  };

  const handleUndoDelete = async () => {
    if (!undoRippleId) return;
    const idToRestore = undoRippleId;
    setUndoRippleId(null);
    clearTimeout(undoTimerRef.current);
    await restoreRipple(idToRestore);
  };

  const handleExport = async (format: 'md' | 'txt' | 'json') => {
    const input = {
      bookTitle,
      author,
      notebook,
      threads: sortedThreads,
      ripples: activeRipples,
      links: activeLinks,
      words,
      readDatesLabel,
      timeSpentLabel,
      order: exportOrder,
      includeContext: includeContextInExport,
    };
    const filename = getRippleNotesFilename(bookTitle, format);
    const content =
      format === 'md'
        ? buildNotebookMarkdown(input)
        : format === 'txt'
          ? buildNotebookText(input)
          : buildNotebookJson(input);
    const mimeType =
      format === 'md'
        ? 'text/markdown;charset=utf-8'
        : format === 'txt'
          ? 'text/plain;charset=utf-8'
          : 'application/json;charset=utf-8';

    const outcome = await shareOrDownloadTextFile({
      filename,
      content,
      mimeType,
      title: `${bookTitle} - Ripple Notes`,
    });
    setExportMessage(outcome === 'shared' ? `Shared ${filename}` : `Downloaded ${filename}`);
    window.setTimeout(() => setExportMessage(''), 3000);
  };

  const scrollToThreadCard = (threadId: string) => {
    setViewTab('statement');
    requestAnimationFrame(() => {
      const el = document.getElementById(`thread-card-${threadId}`);
      el?.scrollIntoView({behavior: 'smooth', block: 'center'});
    });
  };

  const thoughtsBlock = thoughtsMatchesSearch ? (
    <section className={styles.thoughtsSection} aria-label="My thoughts">
      <div className={styles.thoughtsHeader}>
        <h2 className="type-h3" style={{margin: 0}}>
          My thoughts
        </h2>
        <button
          type="button"
          className={[styles.iconActionBtn, styles.thoughtsToggleBtn].join(' ')}
          onClick={() => setThoughtsPosition((p) => (p === 'bottom' ? 'top' : 'bottom'))}
        >
          <ArrowUpDown size={13} strokeWidth={1.75} />
          <span>Move to {thoughtsPosition === 'bottom' ? 'top' : 'bottom'}</span>
        </button>
      </div>
      <NotebookEditor
        bookId={bookId}
        bookTitle={bookTitle}
        notebook={notebook}
        highlights={[]}
        embedded
      />
    </section>
  ) : null;

  return (
    <div className={styles.root}>
      <div className={styles.printOnlyHeader}>
        <h1 style={{margin: 0, fontFamily: 'Georgia, serif'}}>{bookTitle} - Ripple Notes</h1>
        {author && <p style={{margin: '4px 0 0'}}>By {author}</p>}
        <p style={{margin: '6px 0 0', fontSize: '13px'}}>
          {sortedThreads.length} {sortedThreads.length === 1 ? 'statement' : 'statements'} ·{' '}
          {activeRipples.length} {activeRipples.length === 1 ? 'ripple' : 'ripples'} ·{' '}
          {activeLinks.length} {activeLinks.length === 1 ? 'connection' : 'connections'}
          {readDatesLabel ? ` · ${readDatesLabel}` : ''}
          {timeSpentLabel ? ` · ${timeSpentLabel}` : ''}
        </p>
      </div>

      <div className={styles.controlsRow}>
        <div className={styles.segmented} role="tablist" aria-label="Notebook view mode">
          <button
            type="button"
            role="tab"
            id="tab-by-statement"
            aria-selected={viewTab === 'statement'}
            className={[styles.segBtn, viewTab === 'statement' ? styles.segBtnActive : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => setViewTab('statement')}
          >
            By statement
          </button>
          <button
            type="button"
            role="tab"
            id="tab-timeline"
            aria-selected={viewTab === 'timeline'}
            className={[styles.segBtn, viewTab === 'timeline' ? styles.segBtnActive : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => setViewTab('timeline')}
          >
            Timeline
          </button>
          <button
            type="button"
            role="tab"
            id="tab-connections"
            aria-selected={viewTab === 'connections'}
            className={[styles.segBtn, viewTab === 'connections' ? styles.segBtnActive : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => setViewTab('connections')}
          >
            Connections ({activeLinks.length})
          </button>
        </div>

        <div className={styles.searchWrap}>
          <Search size={15} strokeWidth={1.75} aria-hidden="true" />
          <input
            id="notebook-search"
            type="search"
            className={styles.searchInput}
            placeholder="Search quotes, ripples, thoughts..."
            aria-label="Search notebook"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.exportPanel}>
        <div className={styles.exportOptions}>
          <label className="type-small" style={{color: 'var(--muted)'}}>
            Export order{' '}
            <select
              className={styles.orderSelect}
              aria-label="Export order"
              value={exportOrder}
              onChange={(e) => setExportOrder(e.target.value as RippleExportOrder)}
            >
              <option value="statement">By statement</option>
              <option value="timeline">Timeline</option>
            </select>
          </label>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={includeContextInExport}
              onChange={(e) => setIncludeContextInExport(e.target.checked)}
            />
            <span>Include passage context</span>
          </label>
        </div>

        <div className={styles.exportButtons}>
          <Button
            id="export-markdown-btn"
            variant="secondary"
            size="sm"
            leftIcon={<Download size={15} strokeWidth={1.75} />}
            onClick={() => void handleExport('md')}
          >
            Markdown (.md)
          </Button>
          <Button
            id="export-pdf-btn"
            variant="secondary"
            size="sm"
            leftIcon={<Printer size={15} strokeWidth={1.75} />}
            onClick={() => window.print()}
          >
            PDF / Print
          </Button>
          <Button
            id="export-txt-btn"
            variant="secondary"
            size="sm"
            leftIcon={<FileText size={15} strokeWidth={1.75} />}
            onClick={() => void handleExport('txt')}
          >
            Text (.txt)
          </Button>
          <Button
            id="export-json-btn"
            variant="ghost"
            size="sm"
            onClick={() => void handleExport('json')}
          >
            JSON
          </Button>
        </div>
      </div>

      {exportMessage && (
        <p className="type-small" role="status" style={{margin: 0, color: 'var(--accent)'}}>
          {exportMessage}
        </p>
      )}

      {thoughtsPosition === 'top' && thoughtsBlock}

      {viewTab === 'statement' && (
        <section className={styles.threadList} aria-label="Statements and ripples">
          {filteredThreads.length === 0 ? (
            <div className={styles.emptyState}>
              {q
                ? 'No statements or ripples match your search.'
                : 'No highlighted statements yet. Select any sentence in the reader to begin your first thread.'}
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const tRipples = ripplesByThread.get(thread.id) || [];
              const tLinks = activeLinks.filter(
                (l) => l.fromThreadId === thread.id || l.toThreadId === thread.id,
              );
              const colorHex =
                HIGHLIGHT_COLORS.find((c) => c.id === thread.color)?.hex || '#d7eea2';
              const hasContext = Boolean(thread.contextBefore || thread.contextAfter);
              const contextOpen = expandedContextIds.includes(thread.id);

              return (
                <article
                  key={thread.id}
                  id={`thread-card-${thread.id}`}
                  className={styles.threadCard}
                >
                  <div className={styles.threadHeader}>
                    <div className={styles.threadBadges}>
                      <span
                        className={styles.colorSwatch}
                        style={{backgroundColor: thread.hasHighlight !== false ? colorHex : 'var(--accent)'}}
                        aria-hidden="true"
                      />
                      <span className={styles.chapterBadge}>
                        {thread.anchor.chapterLabel || `Chapter ${thread.anchor.chapter + 1}`}
                      </span>
                    </div>

                    <div className={styles.threadActions}>
                      {book && (
                        <button
                          type="button"
                          className={styles.iconActionBtn}
                          onClick={() =>
                            navigate(
                              `/read/${encodeURIComponent(book.id)}?chapter=${thread.anchor.chapter}&highlight=${encodeURIComponent(thread.id)}`,
                            )
                          }
                        >
                          <BookOpen size={13} strokeWidth={1.75} />
                          <span>Passage</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.iconActionBtn}
                        onClick={() => setConnectSourceThread(thread)}
                      >
                        <Link2 size={13} strokeWidth={1.75} />
                        <span>Connect</span>
                      </button>
                      <button
                        type="button"
                        className={styles.iconActionBtn}
                        onClick={() =>
                          setShareState({
                            quote: thread.anchor.quote,
                            chapterLabel:
                              thread.anchor.chapterLabel || `Chapter ${thread.anchor.chapter + 1}`,
                            ripples: tRipples,
                          })
                        }
                      >
                        <Share2 size={13} strokeWidth={1.75} />
                        <span>Card</span>
                      </button>
                      <button
                        type="button"
                        className={styles.iconActionBtn}
                        onClick={() => {
                          setComposingThreadId(thread.id);
                          setComposerText('');
                        }}
                      >
                        <MessageSquarePlus size={13} strokeWidth={1.75} />
                        <span>Add ripple</span>
                      </button>
                    </div>
                  </div>

                  <blockquote className={styles.quoteBlock}>
                    &ldquo;{thread.anchor.quote.trim()}&rdquo;
                  </blockquote>

                  {hasContext && (
                    <>
                      <button
                        type="button"
                        className={styles.contextToggleBtn}
                        onClick={() =>
                          setExpandedContextIds((prev) =>
                            prev.includes(thread.id)
                              ? prev.filter((x) => x !== thread.id)
                              : [...prev, thread.id],
                          )
                        }
                      >
                        {contextOpen ? 'Hide context' : 'Show surrounding context'}
                      </button>
                      {contextOpen && (
                        <div className={styles.contextBox}>
                          {thread.contextBefore ? `...${thread.contextBefore} ` : ''}
                          <strong style={{color: 'var(--text)'}}>
                            {thread.anchor.quote.trim()}
                          </strong>
                          {thread.contextAfter ? ` ${thread.contextAfter}...` : ''}
                        </div>
                      )}
                    </>
                  )}

                  {tRipples.length > 0 && (
                    <div className={styles.ripplesTimeline}>
                      {tRipples.map((r) => {
                        const isEditing = editingRippleId === r.id;
                        return (
                          <div key={r.id} className={styles.rippleRow}>
                            <div className={styles.rippleRowHeader}>
                              <span className={styles.rippleSourceTag}>
                                From {r.writtenAtChapterLabel || `Chapter ${r.writtenAtChapter + 1}`}
                              </span>
                              <div className={styles.threadActions}>
                                <span className={styles.rippleDate}>
                                  {new Date(r.createdAt).toLocaleDateString()}
                                </span>
                                <button
                                  type="button"
                                  className={styles.iconActionBtn}
                                  aria-label="Edit ripple"
                                  onClick={() => {
                                    setEditingRippleId(r.id);
                                    setEditingText(r.text);
                                  }}
                                >
                                  <Pencil size={12} strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  className={[styles.iconActionBtn, styles.iconDangerBtn].join(' ')}
                                  aria-label="Delete ripple"
                                  onClick={() => void handleDeleteRipple(r.id)}
                                >
                                  <Trash2 size={12} strokeWidth={1.75} />
                                </button>
                              </div>
                            </div>

                            {isEditing ? (
                              <form
                                className={styles.inlineComposer}
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (!editingText.trim()) return;
                                  void updateRipple(r.id, editingText.trim()).then(() => {
                                    setEditingRippleId(null);
                                  });
                                }}
                              >
                                <textarea
                                  className={styles.editArea}
                                  rows={3}
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                />
                                <div className={styles.inlineActions}>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setEditingRippleId(null)}
                                  >
                                    Cancel
                                  </Button>
                                  <Button type="submit" variant="primary" size="sm">
                                    Save
                                  </Button>
                                </div>
                              </form>
                            ) : (
                              <p className={styles.rippleBody}>{r.text}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {composingThreadId === thread.id && (
                    <form
                      className={styles.inlineComposer}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!composerText.trim()) return;
                        void addRipple({
                          threadId: thread.id,
                          text: composerText.trim(),
                          writtenAtChapter: book?.chapter ?? thread.anchor.chapter,
                          writtenAtChapterLabel:
                            book?.sectionName ||
                            thread.anchor.chapterLabel ||
                            `Chapter ${(book?.chapter ?? thread.anchor.chapter) + 1}`,
                          writtenAtProgress: book?.progress ?? 0,
                        }).then(() => {
                          setComposingThreadId(null);
                          setComposerText('');
                        });
                      }}
                    >
                      <textarea
                        className={styles.editArea}
                        rows={3}
                        placeholder="Add another ripple to this statement..."
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        autoFocus
                      />
                      <div className={styles.inlineActions}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setComposingThreadId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          disabled={!composerText.trim()}
                          leftIcon={<Check size={14} strokeWidth={1.75} />}
                        >
                          Save ripple
                        </Button>
                      </div>
                    </form>
                  )}

                  {tLinks.length > 0 && (
                    <div className={styles.linksStrip}>
                      {tLinks.map((link) => {
                        const otherId =
                          link.fromThreadId === thread.id ? link.toThreadId : link.fromThreadId;
                        const other = threadById.get(otherId);
                        if (!other) return null;
                        return (
                          <button
                            key={link.id}
                            type="button"
                            className={styles.linkPillBtn}
                            onClick={() => scrollToThreadCard(other.id)}
                          >
                            <Link2 size={12} strokeWidth={1.75} />
                            <span>
                              {link.label ? `${link.label}: ` : ''}
                              &ldquo;{other.anchor.quote.trim().slice(0, 44)}
                              {other.anchor.quote.trim().length > 44 ? '...' : ''}&rdquo;
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {viewTab === 'timeline' && (
        <section className={styles.threadList} aria-label="Ripples timeline">
          {filteredTimelineRipples.length === 0 ? (
            <div className={styles.emptyState}>
              {q
                ? 'No ripples match your search.'
                : 'No ripples written yet. Add notes on statements or use Ripple back while reading.'}
            </div>
          ) : (
            filteredTimelineRipples.map((r) => {
              const parent = threadById.get(r.threadId);
              if (!parent) return null;
              return (
                <article key={r.id} className={styles.threadCard}>
                  <div className={styles.threadHeader}>
                    <span className={styles.rippleSourceTag}>
                      Written in {r.writtenAtChapterLabel || `Chapter ${r.writtenAtChapter + 1}`}
                    </span>
                    <div className={styles.threadActions}>
                      <span className={styles.rippleDate}>
                        {new Date(r.createdAt).toLocaleDateString()}
                      </span>
                      <button
                        type="button"
                        className={[styles.iconActionBtn, styles.iconDangerBtn].join(' ')}
                        aria-label="Delete ripple"
                        onClick={() => void handleDeleteRipple(r.id)}
                      >
                        <Trash2 size={12} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  <p className={styles.rippleBody}>{r.text}</p>

                  <button
                    type="button"
                    className={styles.linkPillBtn}
                    onClick={() => scrollToThreadCard(parent.id)}
                  >
                    <span>
                      Anchored in {parent.anchor.chapterLabel || `Chapter ${parent.anchor.chapter + 1}`}
                      : &ldquo;{parent.anchor.quote.trim().slice(0, 80)}
                      {parent.anchor.quote.trim().length > 80 ? '...' : ''}&rdquo;
                    </span>
                  </button>
                </article>
              );
            })
          )}
        </section>
      )}

      {viewTab === 'connections' && (
        <section className={styles.threadList} aria-label="Connected statements">
          {sortedThreads.length >= 2 && (
            <form
              className={styles.connectionsBuilder}
              onSubmit={(e) => {
                e.preventDefault();
                if (!linkFromId || !linkToId || linkFromId === linkToId) return;
                void createThreadLink({
                  fromThreadId: linkFromId,
                  toThreadId: linkToId,
                  label: linkLabel.trim() || undefined,
                }).then(() => {
                  setLinkFromId('');
                  setLinkToId('');
                });
              }}
            >
              <label className="type-small" style={{display: 'flex', flexDirection: 'column', gap: 4}}>
                <span>Statement A</span>
                <select
                  className="select"
                  value={linkFromId}
                  onChange={(e) => setLinkFromId(e.target.value)}
                  required
                >
                  <option value="">Choose statement...</option>
                  {sortedThreads.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.anchor.chapterLabel}: {t.anchor.quote.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="type-small" style={{display: 'flex', flexDirection: 'column', gap: 4}}>
                <span>Relationship</span>
                <input
                  type="text"
                  className="input"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="builds on, contradicts..."
                />
              </label>

              <label className="type-small" style={{display: 'flex', flexDirection: 'column', gap: 4}}>
                <span>Statement B</span>
                <select
                  className="select"
                  value={linkToId}
                  onChange={(e) => setLinkToId(e.target.value)}
                  required
                >
                  <option value="">Choose statement...</option>
                  {sortedThreads
                    .filter((t) => t.id !== linkFromId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.anchor.chapterLabel}: {t.anchor.quote.slice(0, 48)}
                      </option>
                    ))}
                </select>
              </label>

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!linkFromId || !linkToId || linkFromId === linkToId}
                leftIcon={<Link2 size={14} strokeWidth={1.75} />}
              >
                Link statements
              </Button>
            </form>
          )}

          {filteredLinks.length === 0 ? (
            <div className={styles.emptyState}>
              No connections between statements yet. Use Connect in the reader or the form above to
              link ideas across chapters.
            </div>
          ) : (
            filteredLinks.map((link) => {
              const from = threadById.get(link.fromThreadId);
              const to = threadById.get(link.toThreadId);
              if (!from || !to) return null;
              return (
                <article key={link.id} className={styles.connectionCard}>
                  <div className={styles.connectionRelRow}>
                    <span className={styles.connectionRelBadge}>
                      {link.label || 'Connected ideas'}
                    </span>
                    <button
                      type="button"
                      className={[styles.iconActionBtn, styles.iconDangerBtn].join(' ')}
                      aria-label="Remove connection"
                      onClick={() => void deleteThreadLink(link.id)}
                    >
                      <Trash2 size={13} strokeWidth={1.75} />
                      <span>Unlink</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className={styles.quoteBlock}
                    style={{textAlign: 'left', cursor: 'pointer'}}
                    onClick={() => scrollToThreadCard(from.id)}
                  >
                    <small className={styles.chapterBadge} style={{display: 'block', marginBottom: 4}}>
                      {from.anchor.chapterLabel}
                    </small>
                    &ldquo;{from.anchor.quote.trim()}&rdquo;
                  </button>

                  <button
                    type="button"
                    className={styles.quoteBlock}
                    style={{textAlign: 'left', cursor: 'pointer'}}
                    onClick={() => scrollToThreadCard(to.id)}
                  >
                    <small className={styles.chapterBadge} style={{display: 'block', marginBottom: 4}}>
                      {to.anchor.chapterLabel}
                    </small>
                    &ldquo;{to.anchor.quote.trim()}&rdquo;
                  </button>
                </article>
              );
            })
          )}
        </section>
      )}

      {thoughtsPosition === 'bottom' && thoughtsBlock}

      <ConnectThreadSheet
        open={Boolean(connectSourceThread)}
        sourceThread={connectSourceThread}
        threads={sortedThreads}
        onConnect={async (fromThreadId, toThreadId, label) => {
          await createThreadLink({fromThreadId, toThreadId, label});
        }}
        onClose={() => setConnectSourceThread(null)}
      />

      <RippleShareDialog
        open={Boolean(shareState)}
        bookTitle={bookTitle}
        author={author}
        chapterLabel={shareState?.chapterLabel || ''}
        quote={shareState?.quote || ''}
        ripples={shareState?.ripples || []}
        readerName={profile?.name}
        onClose={() => setShareState(null)}
      />

      {undoRippleId && (
        <div id="ripple-undo-toast" className={styles.undoToast} role="status">
          <span className="type-small">Ripple removed.</span>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw size={13} strokeWidth={1.75} />}
            onClick={() => void handleUndoDelete()}
          >
            Undo
          </Button>
        </div>
      )}
    </div>
  );
}
