import {
  Archive,
  BarChart2,
  Bookmark,
  BookOpen,
  Brain,
  Compass,
  Download,
  File as FileIcon,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MoreHorizontal,
  Music,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {ShelfFileRecord, WordRecord} from '../../db/schema';
import {getCoverUrl} from '../../lib/coverCache';
import {ext, formatSize, IMAGE_TYPES, MEDIA_TYPES, OFFICE_TYPES, triggerFileDownload} from '../../lib/files';
import {getDueWords} from '../../lib/habit';
import {formatLibraryStatsLine} from '../../lib/sessionStats';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover, Button, PageTransition, Pill, Popover, Sheet} from '../../ui';
import {FlashcardsDialog} from '../today/FlashcardsDialog';
import styles from './LibraryPage.module.css';

type SortOrder = 'added' | 'read' | 'title';
type ViewMode = 'grid' | 'list';
type LibraryTab = 'books' | 'wishlist' | 'notes' | 'words';

function FileTypeIcon({record}: {record: ShelfFileRecord}) {
  const extension = ext(record.file.name);
  if (record.kind === 'Images' || Object.hasOwn(IMAGE_TYPES, extension)) {
    return <ImageIcon size={28} strokeWidth={1.75} aria-hidden="true" />;
  }
  if (Object.hasOwn(MEDIA_TYPES, extension)) {
    const isVideo = ['mp4', 'm4v', 'webm', 'ogv', 'mov', 'mkv'].includes(extension);
    return isVideo ? (
      <Video size={28} strokeWidth={1.75} aria-hidden="true" />
    ) : (
      <Music size={28} strokeWidth={1.75} aria-hidden="true" />
    );
  }
  if (['csv', 'tsv', 'xlsx', 'ods'].includes(extension)) {
    return <FileSpreadsheet size={28} strokeWidth={1.75} aria-hidden="true" />;
  }
  if (extension === 'zip') {
    return <Archive size={28} strokeWidth={1.75} aria-hidden="true" />;
  }
  if (record.kind === 'Documents' || OFFICE_TYPES.has(extension)) {
    return <FileText size={28} strokeWidth={1.75} aria-hidden="true" />;
  }
  return <FileIcon size={28} strokeWidth={1.75} aria-hidden="true" />;
}

export function LibraryPage() {
  const files = useShelfStore((s) => s.files);
  const sessions = useShelfStore((s) => s.sessions);
  const words = useShelfStore((s) => s.words);
  const habitWords = useShelfStore((s) => s.habit.words);
  const notebooks = useShelfStore((s) => s.notebooks);
  const threads = useShelfStore((s) => s.threads);
  const ripples = useShelfStore((s) => s.ripples);
  const links = useShelfStore((s) => s.links);
  const notice = useShelfStore((s) => s.notice);
  const storageInfo = useShelfStore((s) => s.storageInfo);
  const removeFile = useShelfStore((s) => s.removeFile);
  const addWord = useShelfStore((s) => s.addWord);
  const updateWord = useShelfStore((s) => s.updateWord);
  const deleteWord = useShelfStore((s) => s.deleteWord);
  const setLastView = useShelfStore((s) => s.setLastView);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const activeTab: LibraryTab =
    paramTab === 'wishlist' || paramTab === 'notes' || paramTab === 'words' ? paramTab : 'books';

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortOrder>('added');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<ShelfFileRecord | null>(null);

  // Notes tab state
  const [notesQuery, setNotesQuery] = useState('');

  // Words tab state
  const [wordQuery, setWordQuery] = useState('');
  const [wordBookFilter, setWordBookFilter] = useState(() => searchParams.get('book') || '');
  const [wordStatusFilter, setWordStatusFilter] = useState<'all' | 'learning' | 'mastered'>('all');
  const [cardsOpen, setCardsOpen] = useState(false);
  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [editingWord, setEditingWord] = useState<WordRecord | null>(null);
  const [wordTerm, setWordTerm] = useState('');
  const [wordKind, setWordKind] = useState<'Word' | 'Expression'>('Word');
  const [wordMeaning, setWordMeaning] = useState('');
  const [wordContext, setWordContext] = useState('');
  const [wordBookId, setWordBookId] = useState('');

  useEffect(() => {
    setLastView('/library');
  }, [setLastView]);

  const setTab = (tab: LibraryTab) => {
    if (tab === 'books') {
      setSearchParams({}, {replace: true});
    } else {
      setSearchParams({tab}, {replace: true});
    }
  };

  const allRecords = useMemo(() => Object.values(files), [files]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords
      .filter(
        (item) =>
          (!filter || item.kind === filter) &&
          [item.title, item.author, item.file.name].some((val) => val?.toLowerCase().includes(q)),
      )
      .sort((a, b) => {
        if (sortBy === 'read') return (b.lastRead || b.added) - (a.lastRead || a.added);
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return b.added - a.added;
      });
  }, [allRecords, filter, query, sortBy]);

  const notebookList = useMemo(() => {
    const q = notesQuery.trim().toLowerCase();
    const activeThreads = threads.filter((t) => !t.deletedAt);
    const activeRipples = ripples.filter((r) => !r.deletedAt);
    const bookIds = new Set<string>();
    for (const nb of Object.values(notebooks)) {
      if (!nb.deletedAt) bookIds.add(nb.bookId);
    }
    for (const t of activeThreads) {
      bookIds.add(t.bookId);
    }

    return [...bookIds]
      .map((bookId) => {
        const nb = notebooks[bookId];
        const bThreads = activeThreads.filter((t) => t.bookId === bookId);
        const bThreadIds = new Set(bThreads.map((t) => t.id));
        const bRipples = activeRipples.filter((r) => bThreadIds.has(r.threadId));
        const bLinks = links.filter(
          (l) => !l.deletedAt && bThreadIds.has(l.fromThreadId) && bThreadIds.has(l.toThreadId),
        );
        const title = nb?.title || files[bookId]?.title || 'Untitled book';
        const plainText = nb?.plainText || '';
        const updatedAt = Math.max(
          nb?.updatedAt || 0,
          ...bThreads.map((t) => t.updatedAt),
          ...bRipples.map((r) => r.updatedAt),
        );
        const snippet =
          plainText ||
          bRipples[0]?.text ||
          (bThreads[0] ? `"${bThreads[0].anchor.quote.trim()}"` : '');
        return {
          bookId,
          title,
          plainText,
          snippet,
          updatedAt,
          threadCount: bThreads.length,
          rippleCount: bRipples.length,
          linkCount: bLinks.length,
          bThreads,
          bRipples,
        };
      })
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.title.toLowerCase().includes(q) ||
          entry.plainText.toLowerCase().includes(q) ||
          entry.bThreads.some((t) => t.anchor.quote.toLowerCase().includes(q)) ||
          entry.bRipples.some((r) => r.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [files, links, notebooks, notesQuery, ripples, threads]);

  const activeWords = useMemo(
    () =>
      words
        .filter((w) => !w.deletedAt)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [words],
  );

  const bookOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const rec of allRecords) {
      map.set(rec.id, rec.title);
    }
    for (const nb of Object.values(notebooks)) {
      if (!nb.deletedAt && !map.has(nb.bookId)) {
        map.set(nb.bookId, nb.title);
      }
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [allRecords, notebooks]);

  const filteredWords = useMemo(() => {
    const q = wordQuery.trim().toLowerCase();
    return activeWords.filter((w) => {
      if (wordBookFilter && (w.bookId || '') !== wordBookFilter) return false;
      if (wordStatusFilter !== 'all' && w.status !== wordStatusFilter) return false;
      if (!q) return true;
      return (
        w.term.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        (w.context || '').toLowerCase().includes(q)
      );
    });
  }, [activeWords, wordBookFilter, wordQuery, wordStatusFilter]);

  const dueCount = useMemo(() => getDueWords(habitWords).length, [habitWords]);

  const handleConfirmRemove = async () => {
    if (!pendingRemove) return;
    const target = pendingRemove;
    setPendingRemove(null);
    await removeFile(target.id);
  };

  const openNewWordModal = () => {
    setEditingWord(null);
    setWordTerm('');
    setWordKind('Word');
    setWordMeaning('');
    setWordContext('');
    setWordBookId(wordBookFilter);
    setWordModalOpen(true);
  };

  const openEditWordModal = (w: WordRecord) => {
    setEditingWord(w);
    setWordTerm(w.term);
    setWordKind(w.kind);
    setWordMeaning(w.meaning);
    setWordContext(w.context || '');
    setWordBookId(w.bookId || '');
    setWordModalOpen(true);
  };

  const handleSaveWordModal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!wordTerm.trim() || !wordMeaning.trim()) return;
    if (editingWord) {
      await updateWord(editingWord.id, {
        term: wordTerm.trim(),
        meaning: wordMeaning.trim(),
        context: wordContext.trim() || undefined,
        bookId: wordBookId || undefined,
      });
    } else {
      await addWord({
        term: wordTerm.trim(),
        kind: wordKind,
        meaning: wordMeaning.trim(),
        context: wordContext.trim() || undefined,
        bookId: wordBookId || undefined,
      });
    }
    setWordModalOpen(false);
  };

  const renderMenu = (item: ShelfFileRecord) => {
    const isOpen = openMenuId === item.id;
    return (
      <div className={styles.menuWrap}>
        <button
          type="button"
          className={styles.moreBtn}
          aria-label={`Actions for ${item.title}`}
          aria-expanded={isOpen}
          onClick={() => setOpenMenuId(isOpen ? null : item.id)}
        >
          <MoreHorizontal size={18} strokeWidth={1.75} />
        </button>

        <Popover
          open={isOpen}
          onClose={() => setOpenMenuId(null)}
          className={styles.menuPopover}
          role="menu"
          ariaLabel={`Actions for ${item.title}`}
        >
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              setOpenMenuId(null);
              navigate(`/read/${encodeURIComponent(item.id)}`);
            }}
          >
            <BookOpen size={16} strokeWidth={1.75} />
            Open
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              setOpenMenuId(null);
              navigate(`/book/${encodeURIComponent(item.id)}`);
            }}
          >
            <BarChart2 size={16} strokeWidth={1.75} />
            Book stats
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              setOpenMenuId(null);
              navigate(`/book/${encodeURIComponent(item.id)}/notes`);
            }}
          >
            <NotebookPen size={16} strokeWidth={1.75} />
            Open notebook
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              setOpenMenuId(null);
              triggerFileDownload(item.file);
            }}
          >
            <Download size={16} strokeWidth={1.75} />
            Save a copy
          </button>
          <button
            type="button"
            role="menuitem"
            className={[styles.menuItem, styles.menuDanger].join(' ')}
            onClick={() => {
              setOpenMenuId(null);
              setPendingRemove(item);
            }}
          >
            <Trash2 size={16} strokeWidth={1.75} />
            Remove
          </button>
        </Popover>
      </div>
    );
  };

  return (
    <PageTransition>
      <main id="library" className="container page-stack">
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <h1 className="type-h1">Library</h1>
            <span className={styles.countText} id="count">
              {activeTab === 'books' &&
                `${allRecords.length} ${allRecords.length === 1 ? 'file' : 'files'}`}
              {activeTab === 'notes' &&
                `${notebookList.length} ${notebookList.length === 1 ? 'notebook' : 'notebooks'}`}
              {activeTab === 'words' &&
                `${activeWords.length} ${activeWords.length === 1 ? 'word' : 'words'}`}
            </span>
          </div>

          <div className={styles.subTabs} id="library-tabs" role="tablist" aria-label="Library sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'books'}
              className={[styles.subTabBtn, activeTab === 'books' ? styles.subTabBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => setTab('books')}
            >
              Books
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'wishlist'}
              className={[styles.subTabBtn, activeTab === 'wishlist' ? styles.subTabBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => setTab('wishlist')}
            >
              Wishlist
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              className={[styles.subTabBtn, activeTab === 'notes' ? styles.subTabBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => setTab('notes')}
            >
              Notes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'words'}
              className={[styles.subTabBtn, activeTab === 'words' ? styles.subTabBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => setTab('words')}
            >
              Words
            </button>
          </div>
        </header>

        {notice && (
          <p id="notice" className={styles.notice} role="status">
            {notice}
          </p>
        )}

        {activeTab === 'books' && (
          <div className={styles.tabSection}>
            <div className={styles.controls}>
              <div className={styles.searchWrap}>
                <Search size={16} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
                <input
                  className={['input', styles.searchInput].join(' ')}
                  id="search"
                  type="search"
                  placeholder="Search library"
                  aria-label="Search files"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <select
                className="select"
                id="filter"
                aria-label="Filter file type"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All files</option>
                <option value="Books">Books</option>
                <option value="Documents">Documents</option>
                <option value="Images">Images</option>
                <option value="Media">Media</option>
                <option value="Other">Other</option>
              </select>

              <select
                className="select"
                id="sort"
                aria-label="Sort library"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOrder)}
              >
                <option value="added">Recently added</option>
                <option value="read">Recently read</option>
                <option value="title">Title A-Z</option>
              </select>

              <div className={styles.viewToggle} role="group" aria-label="View mode">
                <button
                  type="button"
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={[styles.toggleBtn, viewMode === 'grid' ? styles.toggleBtnActive : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setViewMode('grid')}
                >
                  <LayoutGrid size={18} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={[styles.toggleBtn, viewMode === 'list' ? styles.toggleBtnActive : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setViewMode('list')}
                >
                  <List size={18} strokeWidth={1.75} />
                </button>
              </div>

              <Button
                variant="primary"
                leftIcon={<Plus size={18} strokeWidth={1.75} />}
                onClick={() => window.dispatchEvent(new CustomEvent('shelf:open-picker'))}
              >
                Add files
              </Button>
            </div>

            <div id="list" data-drop-zone="library">
              {!filtered.length ? (
                <div className={styles.dropZone}>
                  <span className={styles.emptyIcon} aria-hidden="true">
                    {allRecords.length ? (
                      <Search size={26} strokeWidth={1.75} />
                    ) : (
                      <BookOpen size={26} strokeWidth={1.75} />
                    )}
                  </span>
                  <h2 className="type-h2">
                    {allRecords.length ? 'No matching files' : 'Your library is waiting'}
                  </h2>
                  <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
                    {allRecords.length
                      ? 'Try another search term or clear your active filter.'
                      : 'Drop EPUB, PDF, CBZ, Markdown, Office or media files here, or grab a free classic.'}
                  </p>
                  <div className={styles.emptyActions}>
                    {allRecords.length ? (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setQuery('');
                          setFilter('');
                        }}
                      >
                        Clear filters
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          leftIcon={<Compass size={18} strokeWidth={1.75} />}
                          onClick={() => navigate('/discover')}
                        >
                          Browse Discover
                        </Button>
                        <Button
                          variant="primary"
                          leftIcon={<Plus size={18} strokeWidth={1.75} />}
                          onClick={() => window.dispatchEvent(new CustomEvent('shelf:open-picker'))}
                        >
                          Add files
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ) : viewMode === 'grid' ? (
                <div className={styles.grid}>
                  {filtered.map((item) => {
                    const tileSource = getCoverUrl(item);
                    const extension = (ext(item.file.name) || 'FILE').toUpperCase();
                    const progressBadge =
                      typeof item.progress === 'number' && item.progress > 0
                        ? `${Math.round(item.progress * 100)}%`
                        : undefined;
                    const statsLine = formatLibraryStatsLine({book: item, sessions, words});

                    return (
                      <article key={item.id} className={styles.tileCard}>
                        <button
                          type="button"
                          className={styles.tileOpenBtn}
                          title={item.title}
                          onClick={() => navigate(`/read/${encodeURIComponent(item.id)}`)}
                        >
                          <div className={styles.tileCoverWrap}>
                            {item.kind === 'Books' || tileSource ? (
                              <BookCover
                                src={tileSource}
                                title={item.title}
                                author={item.author}
                                readTimeBadge={progressBadge}
                              />
                            ) : (
                              <div className={styles.fileFallbackTile}>
                                <FileTypeIcon record={item} />
                                <span className={styles.fileExtLabel}>{extension}</span>
                              </div>
                            )}
                          </div>
                        </button>

                        <div className={styles.tileMetaRow}>
                          <div className={styles.tileText}>
                            <button
                              type="button"
                              className={styles.tileTitleLink}
                              onClick={() => navigate(`/book/${encodeURIComponent(item.id)}`)}
                            >
                              <span className={styles.tileTitle}>{item.title}</span>
                              <span className={styles.tileSub}>
                                {item.author || `${item.kind} · ${formatSize(item.file.size)}`}
                              </span>
                              <span className={styles.tileStats}>{statsLine}</span>
                            </button>
                          </div>
                          {renderMenu(item)}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.list}>
                  {filtered.map((item) => {
                    const tileSource = getCoverUrl(item);
                    const progressPct =
                      typeof item.progress === 'number' && item.progress > 0
                        ? `${Math.round(item.progress * 100)}%`
                        : null;
                    const statsLine = formatLibraryStatsLine({book: item, sessions, words});

                    return (
                      <article key={item.id} className={styles.listRow}>
                        <button
                          type="button"
                          className={styles.listOpen}
                          onClick={() => navigate(`/read/${encodeURIComponent(item.id)}`)}
                        >
                          {item.kind === 'Books' || tileSource ? (
                            <div className={styles.listThumb}>
                              <BookCover src={tileSource} title={item.title} author={item.author} />
                            </div>
                          ) : (
                            <div className={styles.listIconBox}>
                              <FileTypeIcon record={item} />
                            </div>
                          )}
                          <div className={styles.listText}>
                            <div className={styles.tileTitle}>{item.title}</div>
                            <div className={styles.tileSub}>
                              {item.author || item.kind} · {formatSize(item.file.size)}
                            </div>
                            <div className={styles.tileStats}>{statsLine}</div>
                          </div>
                          {progressPct && <Pill tone="neutral">{progressPct}</Pill>}
                        </button>
                        {renderMenu(item)}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'wishlist' && (
          <div className={styles.dropZone}>
            <span className={styles.emptyIcon} aria-hidden="true">
              <Bookmark size={26} strokeWidth={1.75} />
            </span>
            <h2 className="type-h2">Wishlist is ready</h2>
            <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
              Save books you want to read next. Open Library search and custom categories arrive in the next update.
            </p>
            <Button
              variant="secondary"
              leftIcon={<Compass size={18} strokeWidth={1.75} />}
              onClick={() => navigate('/discover')}
            >
              Browse Discover
            </Button>
          </div>
        )}

        {activeTab === 'notes' && (
          <div className={styles.tabSection}>
            <div className={styles.tabBarControls}>
              <div className={styles.searchWrap} style={{maxWidth: 340}}>
                <Search size={16} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
                <input
                  className={['input', styles.searchInput].join(' ')}
                  id="notes-search"
                  type="search"
                  placeholder="Search notebooks"
                  aria-label="Search notebooks"
                  value={notesQuery}
                  onChange={(e) => setNotesQuery(e.target.value)}
                />
              </div>
            </div>

            {notebookList.length === 0 ? (
              <div className={styles.dropZone}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <NotebookPen size={26} strokeWidth={1.75} />
                </span>
                <h2 className="type-h2">
                  {notesQuery ? 'No matching notebooks' : 'No book notebooks yet'}
                </h2>
                <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
                  {notesQuery
                    ? 'Try another keyword across your reading notes.'
                    : 'Open any book in your library and choose Open notebook to keep thoughts forever, even if you later remove the file.'}
                </p>
              </div>
            ) : (
              <div className={styles.notesGrid}>
                {notebookList.map((entry) => {
                  const filePresent = Boolean(files[entry.bookId]);
                  return (
                    <button
                      key={entry.bookId}
                      type="button"
                      className={styles.noteCard}
                      onClick={() => navigate(`/book/${encodeURIComponent(entry.bookId)}/notes`)}
                    >
                      <div className={styles.noteCardTop}>
                        <span className="type-h3">{entry.title}</span>
                        {!filePresent && <Pill tone="neutral">Book removed</Pill>}
                      </div>
                      <p className={styles.noteSnippet}>
                        {entry.snippet || 'Empty notebook. Tap to start writing.'}
                      </p>
                      <div className={styles.noteMeta}>
                        <span>
                          Updated{' '}
                          {new Date(entry.updatedAt || Date.now()).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                        {entry.threadCount > 0 && (
                          <span>
                            · {entry.threadCount}{' '}
                            {entry.threadCount === 1 ? 'statement' : 'statements'}
                          </span>
                        )}
                        {entry.rippleCount > 0 && (
                          <span>
                            · {entry.rippleCount}{' '}
                            {entry.rippleCount === 1 ? 'ripple' : 'ripples'}
                          </span>
                        )}
                        {entry.linkCount > 0 && (
                          <span>
                            · {entry.linkCount} {entry.linkCount === 1 ? 'link' : 'links'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'words' && (
          <div className={styles.tabSection}>
            <div className={styles.controls}>
              <div className={styles.searchWrap}>
                <Search size={16} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
                <input
                  className={['input', styles.searchInput].join(' ')}
                  id="words-search"
                  type="search"
                  placeholder="Search words"
                  aria-label="Search words"
                  value={wordQuery}
                  onChange={(e) => setWordQuery(e.target.value)}
                />
              </div>

              <select
                className="select"
                id="words-book-filter"
                aria-label="Filter by book"
                value={wordBookFilter}
                onChange={(e) => setWordBookFilter(e.target.value)}
              >
                <option value="">All books</option>
                {bookOptions.map(([bookId, title]) => (
                  <option key={bookId} value={bookId}>
                    {title}
                  </option>
                ))}
              </select>

              <select
                className="select"
                id="words-status-filter"
                aria-label="Filter by status"
                value={wordStatusFilter}
                onChange={(e) =>
                  setWordStatusFilter(e.target.value as 'all' | 'learning' | 'mastered')
                }
              >
                <option value="all">All statuses</option>
                <option value="learning">Learning</option>
                <option value="mastered">Mastered</option>
              </select>

              <Button
                variant="secondary"
                leftIcon={<Brain size={16} strokeWidth={1.75} />}
                disabled={!activeWords.length}
                onClick={() => setCardsOpen(true)}
              >
                {dueCount ? `Review ${dueCount}` : 'Review words'}
              </Button>

              <Button
                variant="primary"
                leftIcon={<Plus size={16} strokeWidth={1.75} />}
                onClick={openNewWordModal}
              >
                Add word
              </Button>
            </div>

            {filteredWords.length === 0 ? (
              <div className={styles.dropZone}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <Brain size={26} strokeWidth={1.75} />
                </span>
                <h2 className="type-h2">
                  {activeWords.length ? 'No matching words' : 'Your word bank is empty'}
                </h2>
                <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
                  {activeWords.length
                    ? 'Adjust your search or filters to see your saved vocabulary.'
                    : 'Select any word while reading or add one manually to learn with spaced flashcards.'}
                </p>
              </div>
            ) : (
              <div className={styles.wordsList}>
                {filteredWords.map((w) => {
                  const sourceTitle = w.bookId
                    ? files[w.bookId]?.title || notebooks[w.bookId]?.title
                    : undefined;
                  return (
                    <article key={w.id} className={styles.wordCard}>
                      <div className={styles.wordTop}>
                        <span className={styles.wordTerm}>{w.term}</span>
                        <div className={styles.wordBadges}>
                          <Pill tone={w.status === 'mastered' ? 'accent' : 'neutral'}>
                            {w.status === 'mastered' ? 'Mastered' : 'Learning'}
                          </Pill>
                        </div>
                      </div>
                      <p className={styles.wordMeaning}>{w.meaning}</p>
                      {w.context && <p className={styles.wordContext}>&ldquo;{w.context}&rdquo;</p>}
                      <div className={styles.wordFooter}>
                        <span className="type-small" style={{color: 'var(--muted)', fontSize: 12}}>
                          {sourceTitle ? `From ${sourceTitle}` : w.kind}
                        </span>
                        <div className={styles.wordActions}>
                          <button
                            type="button"
                            className={styles.smallIconBtn}
                            aria-label={`Edit ${w.term}`}
                            onClick={() => openEditWordModal(w)}
                          >
                            <Pencil size={15} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            className={styles.smallIconBtn}
                            aria-label={`Delete ${w.term}`}
                            onClick={() => void deleteWord(w.id)}
                          >
                            <Trash2 size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <footer className="footer-note">
          <span id="storage">{storageInfo || 'Stored privately on your device'}</span>
          <span>EPUB · CBZ · PDF · Office · Markdown · Text · Images · Audio · Video · ZIP</span>
        </footer>

        <Sheet
          open={Boolean(pendingRemove)}
          onClose={() => setPendingRemove(null)}
          title="Remove from library?"
          id="removal"
          desktopMode="modal"
        >
          <div>
            <p className="type-body" id="remove-message" style={{margin: 0}}>
              {pendingRemove
                ? `Remove "${pendingRemove.title}" from Shelf? Your notebook, highlights and reading history stay saved locally.`
                : ''}
            </p>
            <div className={styles.removeActions}>
              <Button variant="secondary" onClick={() => setPendingRemove(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void handleConfirmRemove()}>
                Remove
              </Button>
            </div>
          </div>
        </Sheet>

        <Sheet
          open={wordModalOpen}
          onClose={() => setWordModalOpen(false)}
          title={editingWord ? 'Edit word' : 'Add word'}
          id="word-editor-sheet"
          desktopMode="modal"
        >
          <form className={styles.wordForm} onSubmit={(e) => void handleSaveWordModal(e)}>
            <label className={styles.fieldLabel}>
              <span>Word or expression</span>
              <input
                type="text"
                className="input"
                value={wordTerm}
                onChange={(e) => setWordTerm(e.target.value)}
                required
              />
            </label>
            {!editingWord && (
              <label className={styles.fieldLabel}>
                <span>Type</span>
                <select
                  className="select"
                  value={wordKind}
                  onChange={(e) => setWordKind(e.target.value as 'Word' | 'Expression')}
                >
                  <option value="Word">Word</option>
                  <option value="Expression">Expression</option>
                </select>
              </label>
            )}
            <label className={styles.fieldLabel}>
              <span>Meaning</span>
              <textarea
                className={styles.textarea}
                rows={3}
                value={wordMeaning}
                onChange={(e) => setWordMeaning(e.target.value)}
                required
              />
            </label>
            <label className={styles.fieldLabel}>
              <span>Sentence context (optional)</span>
              <textarea
                className={styles.textarea}
                rows={2}
                value={wordContext}
                onChange={(e) => setWordContext(e.target.value)}
              />
            </label>
            {bookOptions.length > 0 && (
              <label className={styles.fieldLabel}>
                <span>Book (optional)</span>
                <select
                  className="select"
                  value={wordBookId}
                  onChange={(e) => setWordBookId(e.target.value)}
                >
                  <option value="">General vocabulary</option>
                  {bookOptions.map(([bId, title]) => (
                    <option key={bId} value={bId}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={styles.removeActions}>
              <Button variant="ghost" onClick={() => setWordModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!wordTerm.trim() || !wordMeaning.trim()}>
                Save
              </Button>
            </div>
          </form>
        </Sheet>

        <FlashcardsDialog open={cardsOpen} onClose={() => setCardsOpen(false)} />
      </main>
    </PageTransition>
  );
}
