import {
  ArrowLeft,
  BarChart2,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Download,
  Highlighter,
  MoreHorizontal,
  NotebookPen,
  Sparkles,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useNavigate, useParams, useSearchParams} from 'react-router-dom';
import {
  BookmarkRecord,
  HighlightColor,
  HighlightRecord,
  ReadingPosition,
  RippleRecord,
  SessionRecord,
  ThreadLinkRecord,
  ThreadRecord,
} from '../../db/schema';
import {
  applyHighlightsToDom,
  extractContextAroundRange,
  extractFirstWordOrTerm,
  extractSelectionAnchor,
  extractSentenceContext,
  resolveHighlightRange,
  RippleDomMeta,
  SelectionAnchor,
} from '../../lib/annotations';
import {csvRows} from '../../lib/csv';
import {
  bookProgress,
  estimateBookWordCount,
  loadReadable,
  ReadableBook,
  renderChapterAst,
  renderComicPage,
  SafeNode,
} from '../../lib/epub';
import {ext, formatSize, IMAGE_TYPES, MEDIA_TYPES, OFFICE_TYPES, TEXT_TYPES} from '../../lib/files';
import {MarkdownBlock, parseMarkdown} from '../../lib/markdown';
import {OfficeBlock, OfficeFileType, parseOffice} from '../../lib/office';
import {createUuid} from '../../lib/uuid';
import {readZip, ZipArchive} from '../../lib/zip';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, IconButton, Popover, Sheet} from '../../ui';
import {RippleShareDialog} from '../insights/RippleShareDialog';
import {AddWordSheet} from './AddWordSheet';
import {BookmarksDialog} from './BookmarksDialog';
import {ConnectThreadSheet} from './ConnectThreadSheet';
import {DefinePopover} from './DefinePopover';
import {DisplayDialog} from './DisplayDialog';
import {buildEchoCandidates, EchoMatch, findEchoSuggestion} from './echoMatcher';
import type {EchoWorkerResponse} from './echoWorker';
import {HighlightPopover} from './HighlightPopover';
import {HighlightsDrawer} from './HighlightsDrawer';
import {PdfViewer} from './PdfViewer';
import styles from './ReaderPage.module.css';
import {RippleBackSheet} from './RippleBackSheet';
import {MarkdownView, OfficeView, SafeChapterView} from './SafeContentRenderer';
import {ActiveSelectionState, SelectionToolbar} from './SelectionToolbar';

type NonBookContent =
  | {kind: 'loading'}
  | {kind: 'pdf'}
  | {kind: 'image'; url: string; alt: string}
  | {kind: 'media'; mime: string; url: string; isVideo: boolean}
  | {kind: 'office'; blocks: OfficeBlock[]}
  | {kind: 'markdown'; blocks: MarkdownBlock[]}
  | {kind: 'csv'; rows: string[][]}
  | {kind: 'text'; text: string}
  | {kind: 'zip'; zip: ZipArchive}
  | {kind: 'unknown'; name: string; size: number}
  | {kind: 'error'; message: string};

const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, pre, img, td, dt, dd';

function estimateChapterWords(blocks: HTMLElement[]): number {
  let count = 0;
  for (const node of blocks) {
    const text = node.textContent?.trim();
    if (text) count += text.split(/\s+/).length;
  }
  return count;
}

export function ReaderPage() {
  const {id: rawId} = useParams();
  const id = rawId ? decodeURIComponent(rawId) : '';
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const files = useShelfStore((s) => s.files);
  const initialized = useShelfStore((s) => s.initialized);
  const settings = useShelfStore((s) => s.settings);
  const lastView = useShelfStore((s) => s.lastView);
  const profile = useShelfStore((s) => s.profile);
  const allHighlights = useShelfStore((s) => s.highlights);
  const allThreads = useShelfStore((s) => s.threads);
  const allRipples = useShelfStore((s) => s.ripples);
  const allLinks = useShelfStore((s) => s.links);
  const updateSettings = useShelfStore((s) => s.updateSettings);
  const updateFileRecord = useShelfStore((s) => s.updateFileRecord);
  const addReadingTick = useShelfStore((s) => s.addReadingTick);
  const upsertSession = useShelfStore((s) => s.upsertSession);
  const updateHighlight = useShelfStore((s) => s.updateHighlight);
  const deleteHighlight = useShelfStore((s) => s.deleteHighlight);
  const createThread = useShelfStore((s) => s.createThread);
  const addRipple = useShelfStore((s) => s.addRipple);
  const createThreadLink = useShelfStore((s) => s.createThreadLink);

  const item = files[id];
  const bookHighlights = useMemo(
    () => allHighlights.filter((h) => !h.deletedAt && h.bookId === id),
    [allHighlights, id],
  );
  const bookThreads = useMemo(
    () => allThreads.filter((t) => !t.deletedAt && t.bookId === id),
    [allThreads, id],
  );
  const bookThreadIds = useMemo(() => new Set(bookThreads.map((t) => t.id)), [bookThreads]);
  const bookRipples = useMemo(
    () => allRipples.filter((r) => !r.deletedAt && bookThreadIds.has(r.threadId)),
    [allRipples, bookThreadIds],
  );
  const bookLinks = useMemo(
    () =>
      allLinks.filter(
        (l) => !l.deletedAt && bookThreadIds.has(l.fromThreadId) && bookThreadIds.has(l.toThreadId),
      ),
    [allLinks, bookThreadIds],
  );

  const ripplesCountByThread = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of bookRipples) {
      map.set(r.threadId, (map.get(r.threadId) || 0) + 1);
    }
    return map;
  }, [bookRipples]);

  const linksCountByThread = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of bookLinks) {
      map.set(l.fromThreadId, (map.get(l.fromThreadId) || 0) + 1);
      map.set(l.toThreadId, (map.get(l.toThreadId) || 0) + 1);
    }
    return map;
  }, [bookLinks]);

  const rippleMetaById = useMemo(() => {
    const map = new Map<string, RippleDomMeta>();
    for (const t of bookThreads) {
      const tRipples = bookRipples.filter((r) => r.threadId === t.id);
      map.set(t.id, {
        rippleCount: tRipples.length,
        hasLaterRipple: tRipples.some((r) => r.writtenAtChapter > t.anchor.chapter),
      });
    }
    return map;
  }, [bookThreads, bookRipples]);

  const [book, setBook] = useState<ReadableBook | null>(null);
  const [chapter, setChapter] = useState(0);
  const [chapterNodes, setChapterNodes] = useState<SafeNode[] | null>(null);
  const [comicPage, setComicPage] = useState<{url: string; alt: string} | null>(null);
  const [chapterLoading, setChapterLoading] = useState(false);
  const [chapterError, setChapterError] = useState<string | null>(null);
  const [nonBook, setNonBook] = useState<NonBookContent>({kind: 'loading'});
  const [progressLabel, setProgressLabel] = useState('');
  const [chapterTimeLeft, setChapterTimeLeft] = useState('');
  const [bookmarkStatus, setBookmarkStatus] = useState('');
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [highlightsDrawerOpen, setHighlightsDrawerOpen] = useState(false);
  const [rippleBackState, setRippleBackState] = useState<{open: boolean; threadId: string | null}>({
    open: false,
    threadId: null,
  });
  const [connectSourceThread, setConnectSourceThread] = useState<ThreadRecord | null>(null);
  const [shareCardState, setShareCardState] = useState<{
    quote: string;
    chapterLabel: string;
    ripples: RippleRecord[];
  } | null>(null);
  const [echoMatch, setEchoMatch] = useState<EchoMatch | null>(null);
  const [dismissedEchoChapters, setDismissedEchoChapters] = useState<number[]>([]);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [mediaError, setMediaError] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [zipErrors, setZipErrors] = useState<Record<string, string>>({});

  // Companion highlight / note / word selection states
  const [activeSelection, setActiveSelection] = useState<ActiveSelectionState | null>(null);
  const [hasPaperSelection, setHasPaperSelection] = useState(false);
  const [tappedHighlight, setTappedHighlight] = useState<{
    highlight: HighlightRecord;
    rect: DOMRect;
  } | null>(null);
  const [noteComposer, setNoteComposer] = useState<{
    anchor: SelectionAnchor;
    contextBefore: string;
    contextAfter: string;
    note: string;
  } | null>(null);
  const [wordComposer, setWordComposer] = useState<{term: string; context: string} | null>(null);
  const [externalDefineReq, setExternalDefineReq] = useState<{
    word: string;
    context: string;
    rect: DOMRect;
    nonce: number;
  } | null>(null);

  const paperRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLElement | null>(null);
  const readingBlocksRef = useRef<HTMLElement[]>([]);
  const chapterWordsRef = useRef(0);
  const chapterUrlsRef = useRef<string[]>([]);
  const viewUrlsRef = useRef<string[]>([]);
  const positionTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastScrollYRef = useRef(0);
  const lastActivityRef = useRef<number>(Date.now());
  const pendingRestoreRef = useRef<{
    anchor?: string;
    highlightId?: string;
    position?: ReadingPosition | null;
  } | null>(null);
  const activeBookRef = useRef<{book: ReadableBook; chapter: number} | null>(null);
  const sessionRef = useRef<SessionRecord | null>(null);
  const sessionProgressRef = useRef<number>(0);

  const showStatusToast = useCallback((msg: string) => {
    setBookmarkStatus(msg);
    window.setTimeout(() => {
      setBookmarkStatus((prev) => (prev === msg ? '' : prev));
    }, 2600);
  }, []);

  const revokeList = (urls: string[]) => {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls.length = 0;
  };

  useEffect(() => {
    document.body.classList.add('reading-mode');
    window.scrollTo(0, 0);
    return () => {
      document.body.classList.remove('reading-mode');
    };
  }, []);

  // Initialize and flush per-book SessionRecord
  useEffect(() => {
    if (!id || !item) return;
    const now = Date.now();
    sessionRef.current = {
      id: createUuid(),
      bookId: id,
      start: now,
      end: now,
      activeSeconds: 0,
      wordsRead: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    sessionProgressRef.current = item.progress ?? 0;

    const flushSession = () => {
      const current = sessionRef.current;
      if (!current || current.activeSeconds <= 0) return;
      void upsertSession({...current, updatedAt: Date.now()});
    };

    const onVisibility = () => {
      if (document.hidden) flushSession();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushSession);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushSession);
      flushSession();
      sessionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, Boolean(item)]);

  useEffect(() => {
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['scroll', 'keydown', 'pointerdown', 'touchstart', 'wheel'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, {passive: true}));

    const interval = setInterval(() => {
      if (document.hidden) return;
      const media = paperRef.current?.querySelector('video, audio') as HTMLMediaElement | null;
      const engaged =
        Date.now() - lastActivityRef.current < 120000 ||
        document.activeElement?.localName === 'iframe' ||
        Boolean(media && !media.paused);
      if (!engaged) return;
      void addReadingTick(5);

      if (sessionRef.current) {
        const now = Date.now();
        sessionRef.current = {
          ...sessionRef.current,
          end: now,
          activeSeconds: sessionRef.current.activeSeconds + 5,
          updatedAt: now,
        };
        void upsertSession(sessionRef.current);
      }
    }, 5000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      clearInterval(interval);
    };
  }, [addReadingTick, upsertSession]);

  // Auto-hide chrome on scroll down, re-show on scroll up
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollYRef.current;
      lastScrollYRef.current = y;
      if (displayOpen || bookmarksOpen || moreOpen) {
        setChromeVisible(true);
        return;
      }
      if (y < 40 || delta < -8) {
        setChromeVisible(true);
      } else if (y > 96 && delta > 14) {
        setChromeVisible(false);
      }
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, [bookmarksOpen, displayOpen, moreOpen]);

  useEffect(() => {
    if (displayOpen || bookmarksOpen || moreOpen) {
      setChromeVisible(true);
    }
  }, [bookmarksOpen, displayOpen, moreOpen]);

  const readingGuide = useCallback(() => {
    const height = topBarRef.current?.getBoundingClientRect().height || 60;
    return Math.max(32, height + 12);
  }, []);

  const readingPosition = useCallback((): ReadingPosition | null => {
    const blocks = readingBlocksRef.current;
    if (!blocks.length) return null;
    const guide = readingGuide();
    const blockIdx = blocks.findIndex((node) => node.getBoundingClientRect().bottom > guide);
    const index = blockIdx < 0 ? blocks.length - 1 : blockIdx;
    const bounds = blocks[index].getBoundingClientRect();
    const offset =
      Math.round(Math.min(1, Math.max(0, (guide - bounds.top) / Math.max(1, bounds.height))) * 1000) /
      1000;
    return {
      block: index,
      offset,
      atTop: window.scrollY === 0,
      fraction: (index + offset) / blocks.length,
    };
  }, [readingGuide]);

  const restorePosition = useCallback(
    (position: ReadingPosition | null | undefined) => {
      if (!position || position.atTop) return;
      const node = readingBlocksRef.current[position.block];
      if (!node) return;
      const bounds = node.getBoundingClientRect();
      window.scrollBy(0, bounds.top + bounds.height * (position.offset || 0) - readingGuide());
    },
    [readingGuide],
  );

  const updateReadout = useCallback((targetBook: ReadableBook, chapIdx: number, fraction: number) => {
    const atEnd =
      chapIdx === targetBook.chapters.length - 1 &&
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const progress = atEnd ? 1 : bookProgress(targetBook, chapIdx, fraction);
    setProgressLabel(`${Math.round(progress * 100)}%`);

    if (targetBook.comic) {
      setChapterTimeLeft(`Page ${chapIdx + 1} of ${targetBook.chapters.length}`);
    } else {
      const remainingWords = Math.max(0, chapterWordsRef.current * (1 - fraction));
      const minsLeft = Math.max(1, Math.ceil(remainingWords / 230));
      setChapterTimeLeft(
        fraction >= 0.96 || atEnd ? 'End of chapter' : `${minsLeft} min left in chapter`,
      );
    }
    return progress;
  }, []);

  const flushPosition = useCallback(() => {
    clearTimeout(positionTimerRef.current);
    const current = activeBookRef.current;
    const currentItem = useShelfStore.getState().files[id];
    if (!current || !currentItem || !readingBlocksRef.current.length) return;
    const pos = readingPosition();
    if (!pos) return;
    setCurrentBlockIndex(pos.block);
    const progress = updateReadout(current.book, current.chapter, pos.fraction);

    if (sessionRef.current && currentItem.wordCount && progress > sessionProgressRef.current) {
      const deltaWords = Math.round((progress - sessionProgressRef.current) * currentItem.wordCount);
      if (deltaWords > 0) {
        sessionRef.current.wordsRead += deltaWords;
        sessionProgressRef.current = progress;
      }
    }

    if (
      currentItem.position?.block === pos.block &&
      currentItem.position?.offset === pos.offset &&
      currentItem.position?.atTop === pos.atTop
    ) {
      return;
    }
    void updateFileRecord(id, {position: pos, progress}).catch(() => {
      setBookmarkStatus('Shelf could not save the latest changes.');
    });
  }, [id, readingPosition, updateFileRecord, updateReadout]);

  useEffect(() => {
    const onScroll = () => {
      if (!readingBlocksRef.current.length || !activeBookRef.current) return;
      clearTimeout(positionTimerRef.current);
      positionTimerRef.current = setTimeout(flushPosition, 200);
    };
    const onVisibility = () => {
      if (document.hidden) flushPosition();
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushPosition);
    return () => {
      clearTimeout(positionTimerRef.current);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushPosition);
      flushPosition();
    };
  }, [flushPosition]);

  const openChapter = useCallback(
    async (
      targetBook: ReadableBook,
      index: number,
      anchor: string = '',
      position: ReadingPosition | null = null,
      highlightId: string = '',
    ) => {
      if (index < 0 || index >= targetBook.chapters.length) return;
      flushPosition();
      readingBlocksRef.current = [];
      chapterWordsRef.current = 0;
      setActiveSelection(null);
      setTappedHighlight(null);
      setChapter(index);
      setChapterError(null);
      setChapterLoading(true);
      setBookmarkStatus('');
      revokeList(chapterUrlsRef.current);

      const path = targetBook.chapters[index];
      const urls: string[] = [];

      try {
        if (targetBook.comic) {
          const pageData = await renderComicPage(targetBook, path, urls);
          chapterUrlsRef.current = urls;
          activeBookRef.current = {book: targetBook, chapter: index};
          pendingRestoreRef.current = {
            anchor,
            highlightId,
            position: position || {block: 0, offset: 0, atTop: true, fraction: 0},
          };
          setChapterNodes(null);
          setComicPage(pageData);
        } else {
          const nodes = await renderChapterAst(targetBook, path, urls);
          chapterUrlsRef.current = urls;
          activeBookRef.current = {book: targetBook, chapter: index};
          pendingRestoreRef.current = {anchor, highlightId, position};
          setComicPage(null);
          setChapterNodes(nodes);
        }
        setChapterLoading(false);
      } catch {
        revokeList(urls);
        setChapterLoading(false);
        setChapterError('Shelf could not open this section. You can try another section.');
      }
    },
    [flushPosition],
  );

  // Render DOM highlights whenever chapter finishes loading or highlights change
  const handleTapHighlightMark = useCallback((highlight: HighlightRecord, target: HTMLElement) => {
    setActiveSelection(null);
    setTappedHighlight({highlight, rect: target.getBoundingClientRect()});
  }, []);

  useLayoutEffect(() => {
    if (!book || book.comic || chapterLoading || !chapterNodes) return;
    const container = paperRef.current;
    if (!container) return;
    const chapHighlights = bookHighlights.filter((h) => h.chapter === chapter);
    applyHighlightsToDom(container, chapHighlights, handleTapHighlightMark, rippleMetaById);
  }, [book, bookHighlights, chapter, chapterLoading, chapterNodes, handleTapHighlightMark, rippleMetaById]);

  useLayoutEffect(() => {
    if (!book || chapterLoading || (!chapterNodes && !comicPage)) return;
    const container = paperRef.current;
    if (!container) return;

    let cancelled = false;
    const finalize = async () => {
      const imgs = Array.from(container.querySelectorAll('img[src]')) as HTMLImageElement[];
      await Promise.all(imgs.map((img) => img.decode().catch(() => {})));
      if (cancelled) return;

      const blocks = (Array.from(container.querySelectorAll(BLOCK_SELECTOR)) as HTMLElement[]).filter(
        (node) =>
          node.localName === 'img' ? Boolean(node.getAttribute('src')) : Boolean(node.textContent?.trim()),
      );
      readingBlocksRef.current = blocks.length ? blocks : [container];
      chapterWordsRef.current = estimateChapterWords(readingBlocksRef.current);

      const pending = pendingRestoreRef.current;
      pendingRestoreRef.current = null;
      window.scrollTo(0, 0);
      if (pending?.highlightId) {
        const markEl = container.querySelector(
          `mark[data-highlight-id="${CSS.escape(pending.highlightId)}"]`,
        ) as HTMLElement | null;
        if (markEl) {
          markEl.setAttribute('data-highlight-active', 'true');
          markEl.scrollIntoView({block: 'center'});
          window.setTimeout(() => markEl.removeAttribute('data-highlight-active'), 2200);
        }
      } else if (pending?.anchor) {
        const target = container.querySelector(`[data-anchor="${CSS.escape(pending.anchor)}"]`);
        target?.scrollIntoView();
      } else if (pending?.position) {
        restorePosition(pending.position);
      }

      const pos = readingPosition();
      if (pos) setCurrentBlockIndex(pos.block);
      const progress = updateReadout(book, chapter, pos?.fraction || 0);

      void updateFileRecord(id, {
        chapter,
        position: pos || undefined,
        progress,
        sectionCount: book.chapters.length,
        sectionName: book.names.get(book.chapters[chapter]),
        lastRead: Date.now(),
      });
    };

    void finalize();
    return () => {
      cancelled = true;
    };
  }, [book, chapter, chapterLoading, chapterNodes, comicPage, id, readingPosition, restorePosition, updateFileRecord, updateReadout]);

  useEffect(() => {
    if (!initialized || !item) return;
    let cancelled = false;

    readingBlocksRef.current = [];
    activeBookRef.current = null;
    setBook(null);
    setChapterNodes(null);
    setComicPage(null);
    setChapterError(null);
    setProgressLabel('');
    setChapterTimeLeft('');
    setBookmarkStatus('');
    setMediaError(false);
    setImageError(false);
    setZipErrors({});
    revokeList(viewUrlsRef.current);
    revokeList(chapterUrlsRef.current);

    const dlUrl = URL.createObjectURL(item.file.slice(0, item.file.size, 'application/octet-stream'));
    viewUrlsRef.current.push(dlUrl);
    setDownloadUrl(dlUrl);

    const type = ext(item.file.name);
    const blobUrl = (mime: string) => {
      const u = URL.createObjectURL(item.file.slice(0, item.file.size, mime));
      viewUrlsRef.current.push(u);
      return u;
    };

    const load = async () => {
      try {
        if (type === 'epub' || type === 'cbz') {
          setNonBook({kind: 'loading'});
          const opened = await loadReadable(item.file);
          if (cancelled) return;
          setBook(opened);
          if (!item.wordCount) {
            void estimateBookWordCount(opened).then((wc) => {
              if (!cancelled && wc > 0) void updateFileRecord(item.id, {wordCount: wc});
            });
          }
          const paramChapter = searchParams.get('chapter');
          const paramHighlight = searchParams.get('highlight') || '';
          const parsedChap = paramChapter !== null ? Number(paramChapter) : NaN;
          const startChapter =
            Number.isInteger(parsedChap) && parsedChap >= 0 && parsedChap < opened.chapters.length
              ? parsedChap
              : Math.min(item.chapter || 0, opened.chapters.length - 1);

          await openChapter(
            opened,
            startChapter,
            '',
            paramChapter !== null || paramHighlight ? null : item.position ?? null,
            paramHighlight,
          );
          if (paramChapter !== null || paramHighlight) {
            setSearchParams({}, {replace: true});
          }
          return;
        }

        if (type === 'pdf') {
          setNonBook({kind: 'pdf'});
        } else if (Object.hasOwn(IMAGE_TYPES, type)) {
          setNonBook({kind: 'image', url: blobUrl(IMAGE_TYPES[type]), alt: item.title});
        } else if (Object.hasOwn(MEDIA_TYPES, type)) {
          const mime = MEDIA_TYPES[type];
          setNonBook({
            kind: 'media',
            mime,
            url: blobUrl(mime),
            isVideo: mime.startsWith('video/'),
          });
        } else if (OFFICE_TYPES.has(type)) {
          setNonBook({kind: 'loading'});
          const blocks = await parseOffice(item.file, type as OfficeFileType);
          if (!cancelled) setNonBook({kind: 'office', blocks});
        } else if (type === 'md' || type === 'markdown') {
          setNonBook({kind: 'loading'});
          const blocks = parseMarkdown(await item.file.text());
          if (!cancelled) setNonBook({kind: 'markdown', blocks});
        } else if (type === 'zip') {
          setNonBook({kind: 'loading'});
          const zip = await readZip(item.file);
          if (!cancelled) setNonBook({kind: 'zip', zip});
        } else if (TEXT_TYPES.has(type) || item.file.type.startsWith('text/')) {
          setNonBook({kind: 'loading'});
          const value = await item.file.text();
          if (cancelled) return;
          if (type === 'csv' || type === 'tsv') {
            setNonBook({kind: 'csv', rows: csvRows(value, type === 'csv' ? ',' : '\t')});
          } else {
            setNonBook({kind: 'text', text: value});
          }
        } else {
          setNonBook({kind: 'unknown', name: item.file.name, size: item.file.size});
        }
      } catch (err) {
        if (!cancelled) {
          setNonBook({
            kind: 'error',
            message: err instanceof Error ? err.message : 'Preview unavailable.',
          });
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      revokeList(viewUrlsRef.current);
      revokeList(chapterUrlsRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, initialized]);

  // Run lightweight TF-IDF echo worker on rendered chapter against earlier threads
  const echoReqIdRef = useRef(0);
  useEffect(() => {
    if (!book || book.comic || chapterLoading || !chapterNodes) {
      setEchoMatch(null);
      return;
    }
    if (profile?.echoSuggestions === false || dismissedEchoChapters.includes(chapter)) {
      setEchoMatch(null);
      return;
    }
    const candidates = buildEchoCandidates(bookThreads, bookRipples, chapter);
    if (candidates.length === 0) {
      setEchoMatch(null);
      return;
    }
    const container = paperRef.current;
    if (!container) return;
    const paragraphs = Array.from(container.querySelectorAll('p, li, blockquote'))
      .map((el) => (el.textContent || '').trim())
      .filter((txt) => txt.length > 30);

    if (paragraphs.length === 0) {
      setEchoMatch(null);
      return;
    }

    const reqId = ++echoReqIdRef.current;
    if (typeof Worker !== 'undefined') {
      try {
        const worker = new Worker(new URL('./echoWorker.ts', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = (event: MessageEvent<EchoWorkerResponse>) => {
          if (event.data.requestId === echoReqIdRef.current) {
            setEchoMatch(event.data.match);
          }
          worker.terminate();
        };
        worker.onerror = () => {
          worker.terminate();
          if (reqId === echoReqIdRef.current) {
            setEchoMatch(findEchoSuggestion(paragraphs, candidates));
          }
        };
        worker.postMessage({requestId: reqId, paragraphs, candidates});
        return () => worker.terminate();
      } catch {
        setEchoMatch(findEchoSuggestion(paragraphs, candidates));
        return;
      }
    } else {
      setEchoMatch(findEchoSuggestion(paragraphs, candidates));
    }
  }, [
    book,
    bookRipples,
    bookThreads,
    chapter,
    chapterLoading,
    chapterNodes,
    dismissedEchoChapters,
    profile?.echoSuggestions,
  ]);

  useEffect(() => {
    if (!book) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if ((event.target as Element)?.closest('button, select, input, textarea, a, [role="dialog"], [contenteditable="true"]')) {
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        void openChapter(book, chapter + (event.key === 'ArrowLeft' ? -1 : 1));
      } else if ((event.key === 'r' || event.key === 'R') && !book.comic) {
        event.preventDefault();
        setRippleBackState({open: true, threadId: null});
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [book, chapter, openChapter]);

  const swipeRef = useRef<{x: number; y: number} | null>(null);

  const handleSettingsUpdate = (patch: Parameters<typeof updateSettings>[0]) => {
    const place = book && readingBlocksRef.current.length ? readingPosition() : null;
    void updateSettings(patch);
    if (place) {
      requestAnimationFrame(() => {
        restorePosition({...place, atTop: false});
      });
    }
  };

  const handleAddBookmark = () => {
    if (!item || !book) return;
    const pos = readingPosition();
    if (!pos) return;
    const bookmarks = [...(item.bookmarks || [])];
    const existing = bookmarks.find(
      (mark) => mark.chapter === chapter && mark.position.block === pos.block,
    );
    if (existing) {
      setBookmarkStatus('This spot is already bookmarked.');
      window.setTimeout(() => setBookmarkStatus(''), 2500);
      return;
    }
    const text = (readingBlocksRef.current[pos.block]?.textContent || '').trim().replace(/\s+/g, ' ');
    const section = item.sectionName || `Section ${chapter + 1}`;
    const label = text.length > 85 ? `${text.slice(0, 82)}…` : text || section;
    bookmarks.push({chapter, position: pos, label, section});
    void updateFileRecord(item.id, {bookmarks});
    setBookmarkStatus(item.saved ? 'Bookmark saved.' : 'Bookmark added for this session.');
    window.setTimeout(() => setBookmarkStatus(''), 2500);
  };

  const handleRemoveBookmark = (mark: BookmarkRecord) => {
    if (!item) return;
    const bookmarks = (item.bookmarks || []).filter((entry) => entry !== mark);
    void updateFileRecord(item.id, {bookmarks});
  };

  const openSelectionToolbarFromSelection = useCallback(
    (forceSingleWord: boolean = false) => {
      const container = paperRef.current;
      if (!container || !book || book.comic) return;
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) {
        setHasPaperSelection(false);
        if (!forceSingleWord) setActiveSelection(null);
        return;
      }
      const range = selection.getRangeAt(0);
      const raw = selection.toString();
      const trimmed = raw.trim();
      if (!trimmed || !container.contains(range.commonAncestorContainer)) {
        setHasPaperSelection(false);
        return;
      }
      setHasPaperSelection(true);

      const isSingleWord = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ’'-]{1,29}$/.test(trimmed.replace(/[’']s$/, ''));
      if (isSingleWord && !forceSingleWord) {
        // Single-word selection is handled automatically by DefinePopover; keep toolbar off unless requested
        return;
      }

      const anchor = extractSelectionAnchor(container, range, chapter);
      if (!anchor) return;
      const {contextBefore, contextAfter} = extractContextAroundRange(container, range, 200);
      const rect = range.getBoundingClientRect();
      setActiveSelection({
        anchor,
        contextBefore,
        contextAfter,
        rect,
        firstWord: extractFirstWordOrTerm(trimmed),
        sentenceContext: extractSentenceContext(range),
      });
    },
    [book, chapter],
  );

  useEffect(() => {
    if (!book || book.comic) return;
    let selectionTimer: ReturnType<typeof setTimeout> | undefined;

    const handleSelectionCheck = (force: boolean = false) => {
      openSelectionToolbarFromSelection(force);
    };

    const onMouseUp = (event: MouseEvent) => {
      if ((event.target as Element)?.closest('#selection-toolbar, #highlight-popover, #define')) return;
      window.setTimeout(() => handleSelectionCheck(false), 12);
    };

    const onTouchEnd = (event: TouchEvent) => {
      if ((event.target as Element)?.closest('#selection-toolbar, #highlight-popover, #define')) return;
      window.setTimeout(() => handleSelectionCheck(false), 360);
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      const valid =
        Boolean(sel && sel.rangeCount && sel.toString().trim()) &&
        Boolean(paperRef.current?.contains(sel!.getRangeAt(0).commonAncestorContainer));
      setHasPaperSelection(valid);
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
        clearTimeout(selectionTimer);
        selectionTimer = setTimeout(() => handleSelectionCheck(false), 620);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey && event.key === 'F10') {
        event.preventDefault();
        handleSelectionCheck(true);
      }
    };

    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(selectionTimer);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [book, openSelectionToolbarFromSelection]);

  const handlePaperTap = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('a, button, input, select, video, audio, mark[data-highlight-id]')) return;
    const selection = window.getSelection()?.toString().trim();
    if (selection) return;
    setChromeVisible((prev) => !prev);
  };

  const copyQuoteText = useCallback(
    async (quote: string, withTitle: boolean = false) => {
      const text = withTitle && item ? `"${quote.trim()}" - ${item.title}` : quote.trim();
      try {
        await navigator.clipboard?.writeText(text);
        showStatusToast(withTitle ? 'Quote copied to share.' : 'Copied to clipboard.');
      } catch {
        showStatusToast('Copy unavailable here.');
      }
    },
    [item, showStatusToast],
  );

  if (!initialized) {
    return (
      <main id="reader" className={styles.readerRoot}>
        <div className={styles.paper}>
          <p className="type-body">Opening file...</p>
        </div>
      </main>
    );
  }

  if (!item) {
    return (
      <main id="reader" className={styles.readerRoot}>
        <header className={styles.topBar}>
          <div className={styles.topInner}>
            <div className={styles.topLeft}>
              <IconButton variant="ghost" aria-label="Back" onClick={() => navigate(lastView)}>
                <ArrowLeft size={20} strokeWidth={1.75} />
              </IconButton>
              <h1 className={styles.docTitle}>File not found</h1>
            </div>
          </div>
        </header>
        <div className={styles.paper}>
          <p className="type-body">This file is no longer in your Shelf library.</p>
        </div>
      </main>
    );
  }

  const showTextControls =
    (Boolean(book) && !book?.comic) ||
    nonBook.kind === 'office' ||
    nonBook.kind === 'markdown' ||
    nonBook.kind === 'text';

  const bookmarks = item.bookmarks || [];
  const isCurrentSpotBookmarked = Boolean(
    book &&
      bookmarks.some(
        (mark) => mark.chapter === chapter && mark.position.block === currentBlockIndex,
      ),
  );

  return (
    <main id="reader" className={styles.readerRoot}>
      <header
        ref={topBarRef}
        aria-hidden={!chromeVisible}
        className={[styles.topBar, !chromeVisible ? styles.topBarHidden : '']
          .filter(Boolean)
          .join(' ')}
      >
        <div className={styles.topInner}>
          <div className={styles.topLeft}>
            <IconButton
              variant="ghost"
              id="back"
              aria-label="Back to Shelf"
              onClick={() => {
                flushPosition();
                navigate(lastView);
              }}
            >
              <ArrowLeft size={20} strokeWidth={1.75} />
            </IconButton>
            <h1 id="title" className={styles.docTitle}>
              {item.title}
            </h1>
          </div>

          <div className={styles.topRight}>
            {hasPaperSelection && book && !book.comic && (
              <button
                type="button"
                id="selection-actions-btn"
                className={styles.actionsTrigger}
                onClick={() => openSelectionToolbarFromSelection(true)}
              >
                Actions
              </button>
            )}

            {showTextControls && (
              <div className={styles.anchorWrap}>
                <button
                  type="button"
                  id="display-open"
                  className={styles.aaBtn}
                  aria-label="Display settings"
                  aria-expanded={displayOpen}
                  onClick={() => {
                    setMoreOpen(false);
                    setDisplayOpen((v) => !v);
                  }}
                >
                  Aa
                </button>
                <DisplayDialog
                  open={displayOpen}
                  settings={settings}
                  onUpdate={handleSettingsUpdate}
                  onClose={() => setDisplayOpen(false)}
                />
              </div>
            )}

            {book && !book.comic && (
              <button
                type="button"
                id="ripple-back-btn"
                className={styles.rippleBackBtn}
                aria-label="Ripple back to an earlier note (R)"
                title="Ripple back (R)"
                onClick={() => {
                  setMoreOpen(false);
                  setDisplayOpen(false);
                  setRippleBackState({open: true, threadId: null});
                }}
              >
                <CornerUpLeft size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>Ripple back</span>
              </button>
            )}

            {book && !book.comic && (
              <IconButton
                variant="ghost"
                id="highlights-open"
                aria-label="Highlights and ripples"
                onClick={() => {
                  setMoreOpen(false);
                  setDisplayOpen(false);
                  setHighlightsDrawerOpen(true);
                }}
              >
                <Highlighter size={20} strokeWidth={1.75} />
              </IconButton>
            )}

            {book && (
              <IconButton
                variant="ghost"
                id="bookmark-add"
                className={isCurrentSpotBookmarked ? styles.bookmarkedBtn : ''}
                aria-label="Bookmark this spot"
                disabled={chapterLoading}
                onClick={handleAddBookmark}
              >
                {isCurrentSpotBookmarked ? (
                  <BookmarkCheck size={20} strokeWidth={1.75} />
                ) : (
                  <Bookmark size={20} strokeWidth={1.75} />
                )}
              </IconButton>
            )}

            <div className={styles.anchorWrap}>
              <IconButton
                variant="ghost"
                id="reader-more"
                aria-label="More reader options"
                aria-expanded={moreOpen}
                onClick={() => {
                  setDisplayOpen(false);
                  setMoreOpen((v) => !v);
                }}
              >
                <MoreHorizontal size={20} strokeWidth={1.75} />
              </IconButton>

              <Popover
                open={moreOpen}
                onClose={() => setMoreOpen(false)}
                arrow="top"
                className={styles.menuPopover}
                role="menu"
                ariaLabel="Reader options"
              >
                {book && !book.comic && (
                  <button
                    type="button"
                    role="menuitem"
                    id="menu-highlights"
                    className={styles.menuItem}
                    onClick={() => {
                      setMoreOpen(false);
                      setHighlightsDrawerOpen(true);
                    }}
                  >
                    <Highlighter size={16} strokeWidth={1.75} />
                    {bookHighlights.length
                      ? `Highlights & ripples (${bookHighlights.length})`
                      : 'Highlights & ripples'}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuItem}
                  onClick={() => {
                    setMoreOpen(false);
                    flushPosition();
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
                    setMoreOpen(false);
                    flushPosition();
                    navigate(`/book/${encodeURIComponent(item.id)}`);
                  }}
                >
                  <BarChart2 size={16} strokeWidth={1.75} />
                  Book stats
                </button>
                {book && (
                  <button
                    type="button"
                    role="menuitem"
                    id="bookmark-open"
                    className={styles.menuItem}
                    onClick={() => {
                      setMoreOpen(false);
                      setBookmarksOpen(true);
                    }}
                  >
                    <Bookmark size={16} strokeWidth={1.75} />
                    {bookmarks.length ? `Bookmarks (${bookmarks.length})` : 'Bookmarks'}
                  </button>
                )}
                <a
                  role="menuitem"
                  id="download"
                  className={styles.menuItem}
                  href={downloadUrl}
                  download={item.file.name}
                  onClick={() => setMoreOpen(false)}
                >
                  <Download size={16} strokeWidth={1.75} />
                  Save a copy
                </a>
              </Popover>
            </div>
          </div>
        </div>
      </header>

      <p id="bookmark-status" className={styles.bookmarkStatus} role="status">
        {bookmarkStatus}
      </p>

      <div
        ref={paperRef}
        id="paper"
        className={styles.paper}
        tabIndex={0}
        onClick={handlePaperTap}
        onTouchStart={(e) => {
          swipeRef.current =
            e.touches.length === 1 ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null;
        }}
        onTouchEnd={(e) => {
          if (!swipeRef.current || !book?.comic) return;
          const dx = e.changedTouches[0].clientX - swipeRef.current.x;
          const dy = e.changedTouches[0].clientY - swipeRef.current.y;
          swipeRef.current = null;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            void openChapter(book, chapter + (dx < 0 ? 1 : -1));
          }
        }}
      >
        {book && !book.comic && !chapterLoading && echoMatch && (
          <div id="echo-suggestion-chip" className={styles.echoChipWrap}>
            <button
              type="button"
              className={styles.echoChipBtn}
              onClick={(e) => {
                e.stopPropagation();
                setRippleBackState({open: true, threadId: echoMatch.threadId});
              }}
            >
              <Sparkles size={15} strokeWidth={1.75} className={styles.echoChipIcon} />
              <span>This echoes something you noted in {echoMatch.chapterLabel}</span>
            </button>
            <button
              type="button"
              className={styles.echoDismissBtn}
              aria-label="Dismiss echo suggestion"
              onClick={(e) => {
                e.stopPropagation();
                setEchoMatch(null);
                setDismissedEchoChapters((prev) =>
                  prev.includes(chapter) ? prev : [...prev, chapter],
                );
              }}
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        )}

        {book ? (
          chapterLoading ? (
            <p className="type-body">{book.comic ? 'Opening page...' : 'Opening section...'}</p>
          ) : chapterError ? (
            <p className="type-body">{chapterError}</p>
          ) : comicPage ? (
            <article className={`${styles.reading} ${styles.comic}`}>
              <img src={comicPage.url} alt={comicPage.alt} />
            </article>
          ) : chapterNodes ? (
            <SafeChapterView
              nodes={chapterNodes}
              onJump={(targetChapter, hash) => {
                void openChapter(book, targetChapter, hash);
              }}
            />
          ) : null
        ) : nonBook.kind === 'loading' ? (
          <p className="type-body">Opening file...</p>
        ) : nonBook.kind === 'pdf' ? (
          <PdfViewer
            file={item.file}
            initialPage={item.pdfPage || 1}
            onPageChange={(page) => {
              void updateFileRecord(item.id, {pdfPage: page, lastRead: Date.now()});
            }}
          />
        ) : nonBook.kind === 'image' ? (
          imageError ? (
            <p className="type-body">
              Your browser could not display this image. Use Save a copy to open it elsewhere.
            </p>
          ) : (
            <img
              className={styles.previewImage}
              alt={nonBook.alt}
              src={nonBook.url}
              onError={() => setImageError(true)}
            />
          )
        ) : nonBook.kind === 'media' ? (
          <div className={styles.mediaBox}>
            {nonBook.isVideo ? (
              <video controls preload="metadata" src={nonBook.url} onError={() => setMediaError(true)} />
            ) : (
              <audio controls preload="metadata" src={nonBook.url} onError={() => setMediaError(true)} />
            )}
            {mediaError && (
              <p className="type-body">
                Your browser could not play this format or codec. Use Save a copy to open it elsewhere.
              </p>
            )}
          </div>
        ) : nonBook.kind === 'office' ? (
          <OfficeView blocks={nonBook.blocks} />
        ) : nonBook.kind === 'markdown' ? (
          <MarkdownView blocks={nonBook.blocks} />
        ) : nonBook.kind === 'csv' ? (
          <table>
            <tbody>
              {nonBook.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : nonBook.kind === 'text' ? (
          <article className={styles.reading}>
            <pre>{nonBook.text}</pre>
          </article>
        ) : nonBook.kind === 'zip' ? (
          <div>
            <h2 className="type-h2">Archive contents</h2>
            <ul className={styles.zipList}>
              {[...nonBook.zip.entries.entries()]
                .filter(([path]) => !path.endsWith('/'))
                .map(([path, entry]) => (
                  <li key={path}>
                    <button
                      type="button"
                      title="Save archive entry"
                      onClick={async () => {
                        try {
                          const bytes = await nonBook.zip.read(path);
                          const copy = new Uint8Array(bytes.byteLength);
                          copy.set(bytes);
                          const url = URL.createObjectURL(
                            new Blob([copy], {type: 'application/octet-stream'}),
                          );
                          viewUrlsRef.current.push(url);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = path.split('/').pop() || 'file';
                          link.click();
                        } catch (err) {
                          setZipErrors((prev) => ({
                            ...prev,
                            [path]: err instanceof Error ? err.message : 'Unable to extract.',
                          }));
                        }
                      }}
                    >
                      {path} · {formatSize(entry.size)}
                    </button>
                    {zipErrors[path] && <span> {zipErrors[path]}</span>}
                  </li>
                ))}
            </ul>
          </div>
        ) : nonBook.kind === 'unknown' ? (
          <div>
            <h2 className="type-h2">File details</h2>
            <p className="type-body">
              {nonBook.name} · {formatSize(nonBook.size)}
            </p>
            <p className="type-body">
              A preview is unavailable for this format. Use Save a copy to open it in another app.
            </p>
          </div>
        ) : (
          <div>
            <h2 className="type-h2">Preview unavailable</h2>
            <p className="type-body">{nonBook.message}</p>
            <p className="type-body">The original file is available through Save a copy.</p>
          </div>
        )}
      </div>

      {book && (
        <footer
          aria-hidden={!chromeVisible}
          className={[styles.bottomBar, !chromeVisible ? styles.bottomBarHidden : '']
            .filter(Boolean)
            .join(' ')}
          aria-label="Chapter navigation"
        >
          <div className={styles.bottomInner}>
            <div className={styles.bottomRow}>
              <IconButton
                variant="ghost"
                id="prev"
                aria-label="Previous section"
                disabled={chapter === 0}
                onClick={() => void openChapter(book, chapter - 1)}
              >
                <ChevronLeft size={20} strokeWidth={1.75} />
              </IconButton>

              <select
                id="section"
                className={styles.sectionSelect}
                aria-label={book.comic ? 'Page' : 'Section'}
                value={chapter}
                onChange={(e) => void openChapter(book, Number(e.target.value))}
              >
                {book.chapters.map((path, index) => (
                  <option key={path} value={index}>
                    {book.names.get(path) || `Section ${index + 1}`}
                  </option>
                ))}
              </select>

              <IconButton
                variant="ghost"
                id="next"
                aria-label="Next section"
                disabled={chapter === book.chapters.length - 1}
                onClick={() => void openChapter(book, chapter + 1)}
              >
                <ChevronRight size={20} strokeWidth={1.75} />
              </IconButton>
            </div>

            {book.chapters.length > 1 && (
              <input
                type="range"
                className={styles.rangeInput}
                aria-label="Jump to section"
                min={0}
                max={book.chapters.length - 1}
                value={chapter}
                onChange={(e) => void openChapter(book, Number(e.target.value))}
              />
            )}

            <div className={styles.bottomMeta}>
              <span id="progress-label" aria-label="Progress through the book">
                {progressLabel || '0%'}
              </span>
              <span>{chapterTimeLeft}</span>
            </div>
          </div>
        </footer>
      )}

      <DefinePopover
        paperRef={paperRef}
        bookId={item.id}
        chapter={chapter}
        externalRequest={externalDefineReq}
        onOpenSelectionActions={() => openSelectionToolbarFromSelection(true)}
      />

      <SelectionToolbar
        selection={activeSelection}
        onHighlight={(color: HighlightColor) => {
          if (!activeSelection) return;
          const currentLabel =
            (book && book.names.get(book.chapters[activeSelection.anchor.chapter])) ||
            `Chapter ${activeSelection.anchor.chapter + 1}`;
          void createThread({
            bookId: item.id,
            bookTitle: item.title,
            anchor: {...activeSelection.anchor, chapterLabel: currentLabel},
            contextBefore: activeSelection.contextBefore,
            contextAfter: activeSelection.contextAfter,
            color,
            hasHighlight: true,
          }).then(() => {
            window.getSelection()?.removeAllRanges();
            setHasPaperSelection(false);
            setActiveSelection(null);
            showStatusToast('Highlight saved.');
          });
        }}
        onAddNote={() => {
          if (!activeSelection) return;
          setNoteComposer({
            anchor: activeSelection.anchor,
            contextBefore: activeSelection.contextBefore,
            contextAfter: activeSelection.contextAfter,
            note: '',
          });
          setActiveSelection(null);
        }}
        onConnect={() => {
          if (!activeSelection) return;
          const currentLabel =
            (book && book.names.get(book.chapters[activeSelection.anchor.chapter])) ||
            `Chapter ${activeSelection.anchor.chapter + 1}`;
          void createThread({
            bookId: item.id,
            bookTitle: item.title,
            anchor: {...activeSelection.anchor, chapterLabel: currentLabel},
            contextBefore: activeSelection.contextBefore,
            contextAfter: activeSelection.contextAfter,
            color: 'lime',
            hasHighlight: true,
          }).then((created) => {
            window.getSelection()?.removeAllRanges();
            setHasPaperSelection(false);
            setActiveSelection(null);
            setConnectSourceThread(created.thread);
          });
        }}
        onAddWordToLearn={() => {
          if (!activeSelection) return;
          setWordComposer({
            term: activeSelection.firstWord || activeSelection.anchor.quote.slice(0, 32),
            context: activeSelection.sentenceContext,
          });
          setActiveSelection(null);
        }}
        onLookUp={() => {
          if (!activeSelection || !activeSelection.firstWord) return;
          setExternalDefineReq({
            word: activeSelection.firstWord,
            context: activeSelection.sentenceContext,
            rect: activeSelection.rect,
            nonce: Date.now(),
          });
          setActiveSelection(null);
        }}
        onCopy={() => {
          if (!activeSelection) return;
          void copyQuoteText(activeSelection.anchor.quote, false);
          window.getSelection()?.removeAllRanges();
          setActiveSelection(null);
        }}
        onShare={() => {
          if (!activeSelection) return;
          const currentLabel =
            (book && book.names.get(book.chapters[activeSelection.anchor.chapter])) ||
            `Chapter ${activeSelection.anchor.chapter + 1}`;
          setShareCardState({
            quote: activeSelection.anchor.quote,
            chapterLabel: currentLabel,
            ripples: [],
          });
          window.getSelection()?.removeAllRanges();
          setActiveSelection(null);
        }}
        onClose={() => setActiveSelection(null)}
      />

      <HighlightPopover
        highlight={tappedHighlight?.highlight || null}
        thread={
          tappedHighlight
            ? bookThreads.find((t) => t.id === tappedHighlight.highlight.id) || null
            : null
        }
        ripples={
          tappedHighlight
            ? bookRipples
                .filter((r) => r.threadId === tappedHighlight.highlight.id)
                .sort((a, b) => a.createdAt - b.createdAt)
            : []
        }
        connectedItems={
          tappedHighlight
            ? bookLinks
                .filter(
                  (l) =>
                    l.fromThreadId === tappedHighlight.highlight.id ||
                    l.toThreadId === tappedHighlight.highlight.id,
                )
                .map((link) => {
                  const otherId =
                    link.fromThreadId === tappedHighlight.highlight.id
                      ? link.toThreadId
                      : link.fromThreadId;
                  const otherThread = bookThreads.find((t) => t.id === otherId);
                  return otherThread ? {link, otherThread} : null;
                })
                .filter((x): x is {link: ThreadLinkRecord; otherThread: ThreadRecord} => Boolean(x))
            : []
        }
        anchorRect={tappedHighlight?.rect || null}
        onChangeColor={async (hlId, color) => {
          await updateHighlight(hlId, {color, hasHighlight: true});
          setTappedHighlight((prev) =>
            prev ? {...prev, highlight: {...prev.highlight, color, hasHighlight: true}} : null,
          );
        }}
        onAddRipple={async (threadId, text) => {
          const currentLabel =
            (book && book.names.get(book.chapters[chapter])) || `Chapter ${chapter + 1}`;
          const currentProgress = book ? bookProgress(book, chapter, 0.5) : item.progress ?? 0;
          await addRipple({
            threadId,
            text,
            writtenAtChapter: chapter,
            writtenAtChapterLabel: currentLabel,
            writtenAtProgress: currentProgress,
          });
          showStatusToast('Ripple saved.');
        }}
        onConnect={(threadId) => {
          const found = bookThreads.find((t) => t.id === threadId) || null;
          if (found) setConnectSourceThread(found);
        }}
        onJumpToThread={(targetThread) => {
          if (!book) return;
          if (targetThread.anchor.chapter === chapter && paperRef.current) {
            const mark = paperRef.current.querySelector(
              `mark[data-highlight-id="${CSS.escape(targetThread.id)}"]`,
            ) as HTMLElement | null;
            if (mark) {
              mark.setAttribute('data-highlight-active', 'true');
              mark.scrollIntoView({block: 'center'});
              window.setTimeout(() => mark.removeAttribute('data-highlight-active'), 2200);
              return;
            }
          }
          void openChapter(book, targetThread.anchor.chapter, '', null, targetThread.id);
        }}
        onDelete={async (hlId) => {
          await deleteHighlight(hlId);
          showStatusToast('Removed.');
        }}
        onCopy={(h) => void copyQuoteText(h.quote, false)}
        onShare={(h, tRipples) => {
          const t = bookThreads.find((entry) => entry.id === h.id);
          const chLabel =
            t?.anchor.chapterLabel ||
            (book && book.names.get(book.chapters[h.chapter])) ||
            `Chapter ${h.chapter + 1}`;
          setShareCardState({
            quote: h.quote,
            chapterLabel: chLabel,
            ripples: tRipples,
          });
          setTappedHighlight(null);
        }}
        onClose={() => setTappedHighlight(null)}
      />

      <Sheet
        open={Boolean(noteComposer)}
        onClose={() => setNoteComposer(null)}
        title="Add sentence note"
        id="note-composer-sheet"
        desktopMode="modal"
      >
        {noteComposer && (
          <form
            className={styles.sheetForm}
            onSubmit={(e) => {
              e.preventDefault();
              const text = noteComposer.note.trim();
              if (!text) return;
              const anchorLabel =
                (book && book.names.get(book.chapters[noteComposer.anchor.chapter])) ||
                `Chapter ${noteComposer.anchor.chapter + 1}`;
              const currentLabel =
                (book && book.names.get(book.chapters[chapter])) || `Chapter ${chapter + 1}`;
              const currentProgress = book ? bookProgress(book, chapter, 0.5) : item.progress ?? 0;
              void createThread({
                bookId: item.id,
                bookTitle: item.title,
                anchor: {...noteComposer.anchor, chapterLabel: anchorLabel},
                contextBefore: noteComposer.contextBefore,
                contextAfter: noteComposer.contextAfter,
                color: 'lime',
                hasHighlight: false,
                initialRippleText: text,
                writtenAtChapter: chapter,
                writtenAtChapterLabel: currentLabel,
                writtenAtProgress: currentProgress,
              }).then(() => {
                window.getSelection()?.removeAllRanges();
                setHasPaperSelection(false);
                setNoteComposer(null);
                showStatusToast('Ripple saved.');
              });
            }}
          >
            <blockquote className={styles.quotePreviewBox}>
              &ldquo;{noteComposer.anchor.quote.trim()}&rdquo;
            </blockquote>
            <label className={styles.fieldLabel}>
              <span>Your note</span>
              <textarea
                className={styles.noteTextarea}
                rows={4}
                value={noteComposer.note}
                onChange={(e) => setNoteComposer({...noteComposer, note: e.target.value})}
                placeholder="Write a thought or reaction..."
                autoFocus
                required
              />
            </label>
            <div className={styles.sheetFormActions}>
              <Button variant="ghost" onClick={() => setNoteComposer(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!noteComposer.note.trim()}>
                Save note
              </Button>
            </div>
          </form>
        )}
      </Sheet>

      <AddWordSheet
        open={Boolean(wordComposer)}
        initialTerm={wordComposer?.term || ''}
        initialContext={wordComposer?.context || ''}
        bookId={item.id}
        chapter={chapter}
        onClose={() => setWordComposer(null)}
        onSaved={(term) => {
          window.getSelection()?.removeAllRanges();
          setHasPaperSelection(false);
          showStatusToast(`Saved "${term}" to word bank.`);
        }}
      />

      <HighlightsDrawer
        open={highlightsDrawerOpen}
        highlights={bookHighlights}
        ripplesByThread={ripplesCountByThread}
        linksByThread={linksCountByThread}
        chapterNames={
          book ? book.chapters.map((p, idx) => book.names.get(p) || `Section ${idx + 1}`) : []
        }
        onJump={(h) => {
          if (!book) return;
          if (h.chapter === chapter && paperRef.current) {
            const existing = paperRef.current.querySelector(
              `mark[data-highlight-id="${CSS.escape(h.id)}"]`,
            ) as HTMLElement | null;
            if (existing) {
              existing.setAttribute('data-highlight-active', 'true');
              existing.scrollIntoView({block: 'center'});
              window.setTimeout(() => existing.removeAttribute('data-highlight-active'), 2200);
              return;
            }
            const range = resolveHighlightRange(paperRef.current, h);
            if (range) {
              const rect = range.getBoundingClientRect();
              window.scrollBy({top: rect.top - window.innerHeight / 2, behavior: 'smooth'});
            }
          } else {
            void openChapter(book, h.chapter, '', null, h.id);
          }
        }}
        onDelete={(hlId) => void deleteHighlight(hlId)}
        onOpenNotebook={() => {
          flushPosition();
          navigate(`/book/${encodeURIComponent(item.id)}/notes`);
        }}
        onClose={() => setHighlightsDrawerOpen(false)}
      />

      <RippleBackSheet
        open={rippleBackState.open}
        threads={bookThreads}
        ripples={bookRipples}
        currentChapter={chapter}
        currentChapterLabel={
          (book && book.names.get(book.chapters[chapter])) || `Chapter ${chapter + 1}`
        }
        initialThreadId={rippleBackState.threadId}
        onAddRipple={async (threadId, text) => {
          const currentLabel =
            (book && book.names.get(book.chapters[chapter])) || `Chapter ${chapter + 1}`;
          const currentProgress = book ? bookProgress(book, chapter, 0.5) : item.progress ?? 0;
          await addRipple({
            threadId,
            text,
            writtenAtChapter: chapter,
            writtenAtChapterLabel: currentLabel,
            writtenAtProgress: currentProgress,
          });
          showStatusToast('Ripple saved.');
        }}
        onClose={() => setRippleBackState({open: false, threadId: null})}
      />

      <ConnectThreadSheet
        open={Boolean(connectSourceThread)}
        sourceThread={connectSourceThread}
        threads={bookThreads}
        onConnect={async (fromThreadId, toThreadId, label) => {
          await createThreadLink({fromThreadId, toThreadId, label});
          showStatusToast('Statements connected.');
        }}
        onClose={() => setConnectSourceThread(null)}
      />

      <RippleShareDialog
        open={Boolean(shareCardState)}
        bookTitle={item.title}
        author={item.author}
        chapterLabel={shareCardState?.chapterLabel || ''}
        quote={shareCardState?.quote || ''}
        ripples={shareCardState?.ripples || []}
        readerName={profile?.name}
        onClose={() => setShareCardState(null)}
        onShared={(msg) => showStatusToast(msg)}
      />

      <BookmarksDialog
        open={bookmarksOpen}
        bookmarks={bookmarks}
        onJump={(mark) => {
          if (book) {
            void openChapter(book, mark.chapter, '', mark.position).then(() => {
              paperRef.current?.focus({preventScroll: true});
            });
          }
        }}
        onRemove={handleRemoveBookmark}
        onClose={() => setBookmarksOpen(false)}
      />
    </main>
  );
}
