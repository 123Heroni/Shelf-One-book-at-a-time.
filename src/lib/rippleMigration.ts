import {
  HighlightRecord,
  NotebookRecord,
  RippleRecord,
  ShelfFileRecord,
  ThreadLinkRecord,
  ThreadRecord,
} from '../db/schema';
import {emptyNotebookDoc} from './notebookUtils';
import {createUuid} from './uuid';

export interface MigrationInput {
  files?: ShelfFileRecord[];
  notebooks: NotebookRecord[];
  highlights: HighlightRecord[];
  threads: ThreadRecord[];
  ripples: RippleRecord[];
}

export interface MigrationOutput {
  notebooks: NotebookRecord[];
  threads: ThreadRecord[];
  ripples: RippleRecord[];
  addedThreads: number;
  addedRipples: number;
}

export function normalizeNotebookRecord(
  nb: NotebookRecord,
  bookTitleFallback?: string,
): NotebookRecord {
  const freeform = nb.freeformJSON || nb.contentJSON || emptyNotebookDoc();
  return {
    ...nb,
    title: nb.title || bookTitleFallback || 'Untitled book',
    freeformJSON: freeform,
    contentJSON: freeform,
    plainText: nb.plainText || '',
  };
}

/**
 * Migrates legacy HighlightRecord entries (and legacy notebook contentJSON)
 * into the unified Ripple Notes model:
 * - 1 NotebookRecord per bookId
 * - 1 ThreadRecord per HighlightRecord (preserving thread.id = highlight.id)
 * - 1 RippleRecord if highlight.note is non-empty
 * Safe to call repeatedly (idempotent).
 */
export function migrateHighlightsToThreadsAndRipples(input: MigrationInput): MigrationOutput {
  const now = Date.now();
  const fileTitleByBookId = new Map<string, string>();
  for (const f of input.files || []) {
    fileTitleByBookId.set(f.id, f.title);
  }

  const notebookByBookId = new Map<string, NotebookRecord>();
  for (const rawNb of input.notebooks) {
    const existing = notebookByBookId.get(rawNb.bookId);
    const normalized = normalizeNotebookRecord(rawNb, fileTitleByBookId.get(rawNb.bookId));
    if (!existing || normalized.updatedAt >= existing.updatedAt) {
      notebookByBookId.set(rawNb.bookId, normalized);
    }
  }

  const ensureNotebookFor = (bookId: string, ts: number): NotebookRecord => {
    const existing = notebookByBookId.get(bookId);
    if (existing) return existing;
    const created: NotebookRecord = {
      id: createUuid(),
      bookId,
      title: fileTitleByBookId.get(bookId) || 'Untitled book',
      freeformJSON: emptyNotebookDoc(),
      contentJSON: emptyNotebookDoc(),
      plainText: '',
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    notebookByBookId.set(bookId, created);
    return created;
  };

  const threadById = new Map<string, ThreadRecord>();
  for (const t of input.threads) {
    threadById.set(t.id, t);
  }

  const ripplesByThreadId = new Map<string, RippleRecord[]>();
  for (const r of input.ripples) {
    const arr = ripplesByThreadId.get(r.threadId) || [];
    arr.push(r);
    ripplesByThreadId.set(r.threadId, arr);
  }

  let addedThreads = 0;
  let addedRipples = 0;

  for (const h of input.highlights) {
    const ts = h.createdAt || now;
    const nb = ensureNotebookFor(h.bookId, ts);
    const chapNum = Number.isFinite(h.chapter) ? h.chapter : 0;
    const chapterLabel = `Section ${chapNum + 1}`;

    if (!threadById.has(h.id)) {
      const migratedThread: ThreadRecord = {
        id: h.id,
        notebookId: nb.id,
        bookId: h.bookId,
        anchor: {
          chapter: chapNum,
          chapterLabel,
          quote: h.quote,
          prefix: h.prefix || '',
          suffix: h.suffix || '',
          blockIndex: h.blockIndex ?? 0,
          offset: h.offset ?? 0,
        },
        contextBefore: h.prefix || '',
        contextAfter: h.suffix || '',
        color: h.color || 'lime',
        hasHighlight: h.hasHighlight !== false,
        createdAt: ts,
        updatedAt: h.updatedAt || ts,
        deletedAt: h.deletedAt ?? null,
      };
      threadById.set(h.id, migratedThread);
      addedThreads++;
    }

    const noteText = h.note?.trim();
    if (noteText && !h.deletedAt) {
      const existingRipples = ripplesByThreadId.get(h.id) || [];
      const alreadyHas = existingRipples.some(
        (r) => !r.deletedAt && r.text.trim() === noteText,
      );
      if (!alreadyHas) {
        const ripple: RippleRecord = {
          id: createUuid(),
          threadId: h.id,
          text: noteText,
          writtenAtChapter: chapNum,
          writtenAtChapterLabel: chapterLabel,
          writtenAtProgress: 0,
          createdAt: h.updatedAt || ts,
          updatedAt: h.updatedAt || ts,
          deletedAt: null,
        };
        existingRipples.push(ripple);
        ripplesByThreadId.set(h.id, existingRipples);
        addedRipples++;
      }
    }
  }

  const allRipples: RippleRecord[] = [];
  for (const arr of ripplesByThreadId.values()) {
    allRipples.push(...arr);
  }

  return {
    notebooks: [...notebookByBookId.values()],
    threads: [...threadById.values()],
    ripples: allRipples,
    addedThreads,
    addedRipples,
  };
}

export function countRipplesByThread(ripples: readonly RippleRecord[]): Map<string, RippleRecord[]> {
  const map = new Map<string, RippleRecord[]>();
  for (const r of ripples) {
    if (r.deletedAt) continue;
    const arr = map.get(r.threadId) || [];
    arr.push(r);
    map.set(r.threadId, arr);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => a.createdAt - b.createdAt);
  }
  return map;
}

export function countLinksByThread(links: readonly ThreadLinkRecord[]): Map<string, ThreadLinkRecord[]> {
  const map = new Map<string, ThreadLinkRecord[]>();
  for (const link of links) {
    if (link.deletedAt) continue;
    const fromArr = map.get(link.fromThreadId) || [];
    fromArr.push(link);
    map.set(link.fromThreadId, fromArr);
    if (link.toThreadId !== link.fromThreadId) {
      const toArr = map.get(link.toThreadId) || [];
      toArr.push(link);
      map.set(link.toThreadId, toArr);
    }
  }
  return map;
}
