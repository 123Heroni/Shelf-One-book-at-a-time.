import Dexie, {type Table} from 'dexie';
import {FileKind} from '../lib/files';
import {HabitData, HistoryFactItem} from '../lib/habit';
import {createUuid} from '../lib/uuid';

export interface SyncEntity {
  id: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface ReadingPosition {
  block: number;
  offset: number;
  atTop: boolean;
  fraction: number;
}

export interface BookmarkRecord {
  chapter: number;
  position: ReadingPosition;
  label: string;
  section: string;
}

export type BookStatus = 'reading' | 'finished' | 'abandoned' | 'wishlist-only';

export interface ShelfFileRecord {
  id: string;
  file: File;
  kind: FileKind;
  title: string;
  author?: string;
  added: number;
  saved: boolean;
  cover?: Blob;
  thumb?: Blob;
  chapter?: number;
  position?: ReadingPosition;
  progress?: number;
  sectionCount?: number;
  sectionName?: string;
  lastRead?: number;
  bookmarks?: BookmarkRecord[];
  pdfPage?: number;
  status?: BookStatus;
  finishedAt?: number;
  wordCount?: number;
  catalogPath?: string;
  shelf?: string;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number | null;
}

export type ThemeName = 'dark' | 'sepia' | 'light';
export type FontName = 'serif' | 'sans' | 'mono';
export type SpacingName = 'compact' | 'normal' | 'relaxed';
export type WidthName = 'narrow' | 'normal' | 'wide';

export interface DisplaySettings {
  theme: ThemeName;
  font: FontName;
  size: number;
  spacing: SpacingName;
  width: WidthName;
}

export const DEFAULT_SETTINGS: DisplaySettings = {
  theme: 'dark',
  font: 'serif',
  size: 20,
  spacing: 'normal',
  width: 'normal',
};

export interface ProfileRecord extends SyncEntity {
  name: string;
  avatarEmoji?: string;
  interests: string[];
  dailyGoal: number;
  onboardingCompleted: boolean;
  learnFromReading?: boolean;
  learnedResetAt?: number;
  echoSuggestions?: boolean;
}

export interface ChangeLogRecord {
  id: string;
  entityType:
    | 'profile'
    | 'files'
    | 'sessions'
    | 'highlights'
    | 'notebooks'
    | 'threads'
    | 'ripples'
    | 'links'
    | 'words'
    | 'wishlist'
    | 'categories'
    | 'badges'
    | 'finished';
  entityId: string;
  op: 'upsert' | 'delete';
  updatedAt: number;
  syncedAt?: number | null;
}

export interface SessionRecord extends SyncEntity {
  bookId: string;
  start: number;
  end: number;
  activeSeconds: number;
  wordsRead: number;
}

export type HighlightColor = 'lime' | 'yellow' | 'blue' | 'pink';

export interface HighlightRecord extends SyncEntity {
  bookId: string;
  chapter: number;
  quote: string;
  prefix: string;
  suffix: string;
  blockIndex: number;
  offset: number;
  color: HighlightColor;
  hasHighlight: boolean;
  note?: string;
}

export interface ThreadAnchor {
  chapter: number;
  chapterLabel: string;
  quote: string;
  prefix: string;
  suffix: string;
  blockIndex: number;
  offset: number;
}

export interface ThreadRecord extends SyncEntity {
  notebookId: string;
  bookId: string;
  anchor: ThreadAnchor;
  contextBefore: string;
  contextAfter: string;
  color: HighlightColor;
  hasHighlight?: boolean;
}

export interface RippleRecord extends SyncEntity {
  threadId: string;
  text: string;
  writtenAtChapter: number;
  writtenAtChapterLabel: string;
  writtenAtProgress: number;
}

export interface ThreadLinkRecord {
  id: string;
  fromThreadId: string;
  toThreadId: string;
  label?: string;
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number | null;
}

export interface NotebookRecord extends SyncEntity {
  bookId: string;
  title: string;
  freeformJSON: Record<string, unknown>;
  contentJSON?: Record<string, unknown>;
  plainText: string;
}

export type WordStatus = 'learning' | 'mastered';

export interface WordRecord extends SyncEntity {
  term: string;
  kind: 'Expression' | 'Word';
  meaning: string;
  origin?: string;
  context?: string;
  bookId?: string;
  chapter?: number;
  status: WordStatus;
  added: number;
  box: number;
  due: number;
}

export type WishlistSource = 'catalog' | 'openlibrary' | 'manual';
export type WishlistPriority = 'someday' | 'soon' | 'next-up';

export interface WishlistRecord extends SyncEntity {
  source: WishlistSource;
  title: string;
  author?: string;
  coverUrl?: string;
  catalogPath?: string;
  openLibraryKey?: string;
  categoryIds: string[];
  priority: WishlistPriority;
  reason?: string;
  addedAt: number;
}

export interface CategoryRecord extends SyncEntity {
  name: string;
  color: string;
  order: number;
}

export interface BadgeRecord extends SyncEntity {
  badgeKey: string;
  earnedAt: number;
}

export interface LookupRecord extends SyncEntity {
  query: string;
  tab: 'define' | 'explain' | 'verse' | 'library';
  summary?: string;
}

export interface FinishedRecord extends SyncEntity {
  bookId: string;
  title: string;
  author?: string;
  shelf?: string;
  finishedAt: number;
  totalSeconds: number;
  wordsRead: number;
}

export interface HabitRecord {
  id: 'default';
  data: HabitData;
}

export interface SettingsRecord {
  id: 'default';
  data: DisplaySettings;
}

export interface FactsCacheRecord {
  key: string;
  items: HistoryFactItem[];
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export class ShelfDatabase extends Dexie {
  files!: Table<ShelfFileRecord, string>;
  habit!: Table<HabitRecord, string>;
  settings!: Table<SettingsRecord, string>;
  factsCache!: Table<FactsCacheRecord, string>;
  meta!: Table<MetaRecord, string>;
  profile!: Table<ProfileRecord, string>;
  sessions!: Table<SessionRecord, string>;
  highlights!: Table<HighlightRecord, string>;
  notebooks!: Table<NotebookRecord, string>;
  threads!: Table<ThreadRecord, string>;
  ripples!: Table<RippleRecord, string>;
  links!: Table<ThreadLinkRecord, string>;
  words!: Table<WordRecord, string>;
  wishlist!: Table<WishlistRecord, string>;
  categories!: Table<CategoryRecord, string>;
  badges!: Table<BadgeRecord, string>;
  lookups!: Table<LookupRecord, string>;
  finished!: Table<FinishedRecord, string>;
  changeLog!: Table<ChangeLogRecord, string>;

  constructor(name: string = 'shelf-db') {
    super(name);
    this.version(1).stores({
      files: 'id, kind, title, added, lastRead',
      habit: 'id',
      settings: 'id',
      factsCache: 'key',
      meta: 'key',
    });

    this.version(2)
      .stores({
        files: 'id, kind, title, status, added, lastRead, updatedAt',
        habit: 'id',
        settings: 'id',
        factsCache: 'key',
        meta: 'key',
        profile: 'id, updatedAt',
        sessions: 'id, bookId, start, end, updatedAt',
        highlights: 'id, bookId, chapter, [bookId+chapter], updatedAt',
        notebooks: 'id, bookId, updatedAt',
        words: 'id, term, bookId, status, due, updatedAt',
        wishlist: 'id, title, priority, addedAt, updatedAt',
        categories: 'id, order, updatedAt',
        badges: 'id, badgeKey, earnedAt, updatedAt',
        lookups: 'id, query, createdAt, updatedAt',
        finished: 'id, bookId, finishedAt, updatedAt',
      })
      .upgrade(async (tx) => {
        const now = Date.now();
        await tx
          .table<ShelfFileRecord>('files')
          .toCollection()
          .modify((file) => {
            if (!file.createdAt) file.createdAt = file.added || now;
            if (!file.updatedAt) file.updatedAt = file.lastRead || file.added || now;
            if (file.deletedAt === undefined) file.deletedAt = null;
            if (!file.status && file.kind === 'Books') file.status = 'reading';
          });

        const habitRec = await tx.table<HabitRecord>('habit').get('default');
        const wordsTable = tx.table<WordRecord>('words');
        const existingCount = await wordsTable.count();
        if (existingCount === 0 && habitRec?.data?.words?.length) {
          const migratedWords: WordRecord[] = habitRec.data.words.map((entry) => ({
            id: entry.id || createUuid(),
            term: entry.term,
            kind: entry.kind,
            meaning: entry.meaning,
            origin: entry.origin,
            context: entry.context,
            bookId: entry.bookId,
            chapter: entry.chapter,
            status: entry.status || ((entry.box || 0) >= 5 ? 'mastered' : 'learning'),
            added: entry.added || now,
            box: entry.box || 0,
            due: entry.due || now,
            createdAt: entry.createdAt || entry.added || now,
            updatedAt: entry.updatedAt || entry.added || now,
            deletedAt: entry.deletedAt ?? null,
          }));
          await wordsTable.bulkPut(migratedWords);
        }
      });

    this.version(3).stores({
      files: 'id, kind, title, status, added, lastRead, updatedAt',
      habit: 'id',
      settings: 'id',
      factsCache: 'key',
      meta: 'key',
      profile: 'id, updatedAt',
      sessions: 'id, bookId, start, end, updatedAt',
      highlights: 'id, bookId, chapter, [bookId+chapter], updatedAt',
      notebooks: 'id, bookId, updatedAt',
      words: 'id, term, bookId, status, due, updatedAt',
      wishlist: 'id, title, priority, addedAt, updatedAt',
      categories: 'id, order, updatedAt',
      badges: 'id, badgeKey, earnedAt, updatedAt',
      lookups: 'id, query, createdAt, updatedAt',
      finished: 'id, bookId, finishedAt, updatedAt',
      changeLog: 'id, entityType, entityId, updatedAt, syncedAt',
    });

    this.version(4)
      .stores({
        files: 'id, kind, title, status, added, lastRead, updatedAt',
        habit: 'id',
        settings: 'id',
        factsCache: 'key',
        meta: 'key',
        profile: 'id, updatedAt',
        sessions: 'id, bookId, start, end, updatedAt',
        highlights: 'id, bookId, chapter, [bookId+chapter], updatedAt',
        notebooks: 'id, &bookId, updatedAt',
        threads: 'id, notebookId, bookId, anchor.chapter, createdAt, updatedAt',
        ripples: 'id, threadId, createdAt, updatedAt',
        links: 'id, fromThreadId, toThreadId, createdAt',
        words: 'id, term, bookId, status, due, updatedAt',
        wishlist: 'id, title, priority, addedAt, updatedAt',
        categories: 'id, order, updatedAt',
        badges: 'id, badgeKey, earnedAt, updatedAt',
        lookups: 'id, query, createdAt, updatedAt',
        finished: 'id, bookId, finishedAt, updatedAt',
        changeLog: 'id, entityType, entityId, updatedAt, syncedAt',
      })
      .upgrade(async (tx) => {
        const now = Date.now();
        const filesArr = await tx.table<ShelfFileRecord>('files').toArray();
        const titleByBook = new Map(filesArr.map((f) => [f.id, f.title]));
        const rawNotebooks = await tx.table<NotebookRecord>('notebooks').toArray();
        const rawHighlights = await tx.table<HighlightRecord>('highlights').toArray();

        const nbByBook = new Map<string, NotebookRecord>();
        const duplicateNbIds: string[] = [];
        for (const nb of rawNotebooks) {
          const freeform = nb.freeformJSON || nb.contentJSON || {type: 'doc', content: [{type: 'paragraph'}]};
          const normalized: NotebookRecord = {
            ...nb,
            title: nb.title || titleByBook.get(nb.bookId) || 'Untitled book',
            freeformJSON: freeform,
            contentJSON: freeform,
            plainText: nb.plainText || '',
          };
          const prev = nbByBook.get(nb.bookId);
          if (!prev) {
            nbByBook.set(nb.bookId, normalized);
          } else if (normalized.updatedAt >= prev.updatedAt) {
            duplicateNbIds.push(prev.id);
            nbByBook.set(nb.bookId, normalized);
          } else {
            duplicateNbIds.push(nb.id);
          }
        }

        if (duplicateNbIds.length) {
          await tx.table<NotebookRecord>('notebooks').bulkDelete(duplicateNbIds);
        }

        const threadsToInsert: ThreadRecord[] = [];
        const ripplesToInsert: RippleRecord[] = [];

        for (const h of rawHighlights) {
          const ts = h.createdAt || now;
          let nb = nbByBook.get(h.bookId);
          if (!nb) {
            nb = {
              id: createUuid(),
              bookId: h.bookId,
              title: titleByBook.get(h.bookId) || 'Untitled book',
              freeformJSON: {type: 'doc', content: [{type: 'paragraph'}]},
              contentJSON: {type: 'doc', content: [{type: 'paragraph'}]},
              plainText: '',
              createdAt: ts,
              updatedAt: ts,
              deletedAt: null,
            };
            nbByBook.set(h.bookId, nb);
          }

          const chapNum = Number.isFinite(h.chapter) ? h.chapter : 0;
          const chapterLabel = `Section ${chapNum + 1}`;
          threadsToInsert.push({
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
          });

          if (h.note?.trim() && !h.deletedAt) {
            ripplesToInsert.push({
              id: createUuid(),
              threadId: h.id,
              text: h.note.trim(),
              writtenAtChapter: chapNum,
              writtenAtChapterLabel: chapterLabel,
              writtenAtProgress: 0,
              createdAt: h.updatedAt || ts,
              updatedAt: h.updatedAt || ts,
              deletedAt: null,
            });
          }
        }

        if (nbByBook.size) {
          await tx.table<NotebookRecord>('notebooks').bulkPut([...nbByBook.values()]);
        }
        if (threadsToInsert.length) {
          await tx.table<ThreadRecord>('threads').bulkPut(threadsToInsert);
        }
        if (ripplesToInsert.length) {
          await tx.table<RippleRecord>('ripples').bulkPut(ripplesToInsert);
        }
      });
  }
}

export const db = new ShelfDatabase();
