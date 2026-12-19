import {create} from 'zustand';
import {CatalogBook} from '../data/catalog';
import {migrateFromPrototype} from '../db/migrate';
import {
  BookStatus,
  ChangeLogRecord,
  db,
  DEFAULT_SETTINGS,
  DisplaySettings,
  FontName,
  HighlightColor,
  HighlightRecord,
  NotebookRecord,
  ProfileRecord,
  RippleRecord,
  SessionRecord,
  ShelfFileRecord,
  SpacingName,
  ThemeName,
  ThreadAnchor,
  ThreadLinkRecord,
  ThreadRecord,
  WidthName,
  WordRecord,
} from '../db/schema';
import {normalizeNotebookRecord} from '../lib/rippleMigration';
import {
  BACKUP_REMINDER_DISMISSED_KEY,
  BackupManifest,
  BackupRestoreSummary,
  exportShelfBackup,
  importShelfBackup,
  LAST_BACKUP_META_KEY,
} from '../lib/backup';
import {
  AutoBackupState,
  disconnectAutoBackupFolder,
  getAutoBackupState,
  isFolderAutoBackupSupported,
  pickAutoBackupFolder,
  runManualFolderBackupNow,
  runWeeklyFolderAutoBackupIfDue,
} from '../lib/folderBackup';
import {forgetCoverUrl} from '../lib/coverCache';
import {estimateBookWordCount, loadReadable} from '../lib/epub';
import {
  basicName,
  createThumbnail,
  ext,
  fileRecordId,
  formatSize,
  IMAGE_TYPES,
  kind as classifyKind,
} from '../lib/files';
import {
  calculateStreak,
  computeReviewSchedule,
  dayKey,
  DEFAULT_HABIT,
  generateQuizQuestion,
  HabitData,
  HistoryFactItem,
  metGoal,
  nextWordStatus,
  QuizQuestion,
  secondsOn,
  WordBankEntry,
} from '../lib/habit';
import {fetchLiveFacts} from '../lib/network';
import {emptyNotebookDoc} from '../lib/notebookUtils';
import {createUuid} from '../lib/uuid';

const FONTS: Record<FontName, string> = {
  serif: 'Georgia,"Iowan Old Style","Times New Roman",serif',
  sans: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  mono: 'ui-monospace,Menlo,Consolas,monospace',
};

const SPACINGS: Record<SpacingName, number> = {
  compact: 1.5,
  normal: 1.68,
  relaxed: 1.9,
};

const WIDTHS: Record<WidthName, string> = {
  narrow: '600px',
  normal: '680px',
  wide: '920px',
};

export function sanitizeSettings(raw: Partial<DisplaySettings>): DisplaySettings {
  const themes: ThemeName[] = ['dark', 'sepia', 'light'];
  return {
    theme: raw.theme && themes.includes(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme,
    font: raw.font && Object.hasOwn(FONTS, raw.font) ? raw.font : DEFAULT_SETTINGS.font,
    size: Math.min(36, Math.max(14, Number(raw.size) || DEFAULT_SETTINGS.size)),
    spacing: raw.spacing && Object.hasOwn(SPACINGS, raw.spacing) ? raw.spacing : DEFAULT_SETTINGS.spacing,
    width: raw.width && Object.hasOwn(WIDTHS, raw.width) ? raw.width : DEFAULT_SETTINGS.width,
  };
}

export function applySettingsToDom(settings: DisplaySettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.setProperty('--reading-size', `${settings.size}px`);
  root.setProperty('--reading-font', FONTS[settings.font]);
  root.setProperty('--reading-line', String(SPACINGS[settings.spacing]));
  root.setProperty('--reading-width', WIDTHS[settings.width]);
  document.body.classList.remove('theme-dark', 'theme-sepia', 'theme-light');
  document.body.classList.add(`theme-${settings.theme}`);
}

let persistenceAsked = false;
let importQueue: Promise<string | null> = Promise.resolve(null);
let celebrateTimer: ReturnType<typeof setTimeout> | undefined;

const DISMISSED_GOAL_META_KEY = 'dismissed-goal-suggestion';

async function recordChange(
  entityType: ChangeLogRecord['entityType'],
  entityId: string,
  op: ChangeLogRecord['op'],
): Promise<void> {
  try {
    await db.changeLog.put({
      id: createUuid(),
      entityType,
      entityId,
      op,
      updatedAt: Date.now(),
      syncedAt: null,
    });
  } catch {
    /* ChangeLog persistence is best-effort. */
  }
}

export function requestStoragePersistenceOnce(onDone?: () => void): void {
  if (persistenceAsked || typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  persistenceAsked = true;
  navigator.storage
    .persisted()
    .then((done) => done || navigator.storage.persist())
    .catch(() => {})
    .finally(() => {
      onDone?.();
    });
}

function wordsToHabitEntries(words: WordRecord[]): WordBankEntry[] {
  return words
    .filter((w) => !w.deletedAt)
    .map((w) => ({
      id: w.id,
      term: w.term,
      kind: w.kind,
      meaning: w.meaning,
      origin: w.origin,
      context: w.context,
      bookId: w.bookId,
      chapter: w.chapter,
      status: w.status,
      added: w.added,
      box: w.box,
      due: w.due,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
      deletedAt: w.deletedAt,
    }));
}

export interface AddWordInput {
  term: string;
  kind: 'Expression' | 'Word';
  meaning: string;
  origin?: string;
  context?: string;
  bookId?: string;
  chapter?: number;
}

export interface AddHighlightInput {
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

export interface CreateThreadInput {
  bookId: string;
  bookTitle: string;
  anchor: ThreadAnchor;
  contextBefore: string;
  contextAfter: string;
  color: HighlightColor;
  hasHighlight?: boolean;
  initialRippleText?: string;
  writtenAtChapter?: number;
  writtenAtChapterLabel?: string;
  writtenAtProgress?: number;
}

export interface AddRippleInput {
  threadId: string;
  text: string;
  writtenAtChapter: number;
  writtenAtChapterLabel: string;
  writtenAtProgress: number;
}

export function threadsToCompatibilityHighlights(
  threads: readonly ThreadRecord[],
  ripples: readonly RippleRecord[],
): HighlightRecord[] {
  const firstRippleByThread = new Map<string, RippleRecord>();
  for (const r of ripples) {
    if (r.deletedAt) continue;
    const prev = firstRippleByThread.get(r.threadId);
    if (!prev || r.createdAt < prev.createdAt) {
      firstRippleByThread.set(r.threadId, r);
    }
  }
  return threads
    .filter((t) => !t.deletedAt)
    .map((t) => ({
      id: t.id,
      bookId: t.bookId,
      chapter: t.anchor.chapter,
      quote: t.anchor.quote,
      prefix: t.anchor.prefix,
      suffix: t.anchor.suffix,
      blockIndex: t.anchor.blockIndex,
      offset: t.anchor.offset,
      color: t.color,
      hasHighlight: t.hasHighlight !== false,
      note: firstRippleByThread.get(t.id)?.text,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      deletedAt: t.deletedAt ?? null,
    }));
}

interface ShelfState {
  initialized: boolean;
  files: Record<string, ShelfFileRecord>;
  profile: ProfileRecord | null;
  onboardingOpen: boolean;
  settingsSheetOpen: boolean;
  highlights: HighlightRecord[];
  threads: ThreadRecord[];
  ripples: RippleRecord[];
  links: ThreadLinkRecord[];
  notebooks: Record<string, NotebookRecord>;
  sessions: SessionRecord[];
  words: WordRecord[];
  habit: HabitData;
  settings: DisplaySettings;
  liveFacts: HistoryFactItem[] | null;
  factsRequested: boolean;
  factsLoading: boolean;
  notice: string;
  storageInfo: string;
  celebrateMessage: string;
  quizState: QuizQuestion | null;
  lastView: '/today' | '/discover' | '/library';
  sheetBook: CatalogBook | null;
  streakSheetOpen: boolean;
  lastBackupAt: number | null;
  backupReminderDismissedUntil: number;
  autoBackup: AutoBackupState;
  dismissedGoalFor: number | undefined;

  init: () => Promise<void>;
  reloadFromDb: () => Promise<void>;
  refreshStorageInfo: () => Promise<void>;
  refreshAutoBackup: () => Promise<void>;
  chooseAutoBackupFolder: () => Promise<{folderName: string; lastAutoBackupAt: number}>;
  disconnectAutoBackup: () => Promise<void>;
  triggerFolderBackupNow: () => Promise<number>;
  importFiles: (files: File[], defaults?: {catalogPath?: string; shelf?: string}) => Promise<string | null>;
  updateFileRecord: (id: string, patch: Partial<ShelfFileRecord>) => Promise<void>;
  setBookStatus: (id: string, status: BookStatus) => Promise<void>;
  removeFile: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<DisplaySettings>) => Promise<void>;
  saveProfile: (patch: {
    name?: string;
    avatarEmoji?: string;
    interests?: string[];
    dailyGoal?: number;
    onboardingCompleted?: boolean;
    learnFromReading?: boolean;
    learnedResetAt?: number;
    echoSuggestions?: boolean;
  }) => Promise<void>;
  setLearnFromReading: (enabled: boolean) => Promise<void>;
  setEchoSuggestions: (enabled: boolean) => Promise<void>;
  forgetLearnedProfile: () => Promise<void>;
  setOnboardingOpen: (open: boolean) => void;
  setSettingsSheetOpen: (open: boolean) => void;
  setGoal: (minutes: number) => Promise<void>;
  dismissGoalSuggestion: (goalMinutes: number) => Promise<void>;
  addReadingTick: (seconds: number) => Promise<void>;
  upsertSession: (session: SessionRecord) => Promise<void>;
  addHighlight: (input: AddHighlightInput) => Promise<HighlightRecord>;
  updateHighlight: (
    id: string,
    patch: Partial<Pick<HighlightRecord, 'color' | 'note' | 'hasHighlight'>>,
  ) => Promise<void>;
  deleteHighlight: (id: string) => Promise<void>;
  createThread: (input: CreateThreadInput) => Promise<{thread: ThreadRecord; ripple?: RippleRecord}>;
  updateThread: (
    id: string,
    patch: Partial<Pick<ThreadRecord, 'color' | 'hasHighlight'>>,
  ) => Promise<void>;
  deleteThread: (id: string) => Promise<void>;
  addRipple: (input: AddRippleInput) => Promise<RippleRecord>;
  updateRipple: (id: string, text: string) => Promise<void>;
  deleteRipple: (id: string) => Promise<RippleRecord | null>;
  restoreRipple: (id: string) => Promise<void>;
  createThreadLink: (input: {
    fromThreadId: string;
    toThreadId: string;
    label?: string;
  }) => Promise<ThreadLinkRecord>;
  deleteThreadLink: (id: string) => Promise<void>;
  ensureNotebook: (bookId: string, title: string) => Promise<NotebookRecord>;
  saveNotebook: (
    bookId: string,
    title: string,
    freeformJSON: Record<string, unknown>,
    plainText: string,
  ) => Promise<NotebookRecord>;
  celebrate: (message: string) => void;
  addWord: (word: AddWordInput) => Promise<WordRecord | null>;
  updateWord: (id: string, patch: Partial<Pick<WordRecord, 'term' | 'meaning' | 'context' | 'bookId'>>) => Promise<void>;
  deleteWord: (id: string) => Promise<void>;
  reviewWord: (termOrId: string, knewIt: boolean) => Promise<void>;
  answerQuiz: (year: number) => Promise<void>;
  nextQuizQuestion: () => void;
  ensureQuizQuestion: () => void;
  loadTodayFacts: () => Promise<void>;
  openBookSheet: (book: CatalogBook | null) => void;
  setStreakSheetOpen: (open: boolean) => void;
  setLastView: (view: '/today' | '/discover' | '/library') => void;
  setNotice: (notice: string) => void;
  exportBackup: (includeBookFiles: boolean) => Promise<{blob: Blob; filename: string; manifest: BackupManifest}>;
  restoreBackup: (blob: Blob, mode: 'merge' | 'replace') => Promise<BackupRestoreSummary>;
  dismissBackupReminder: () => Promise<void>;
}

export const useShelfStore = create<ShelfState>((set, get) => ({
  initialized: false,
  files: {},
  profile: null,
  onboardingOpen: false,
  settingsSheetOpen: false,
  highlights: [],
  threads: [],
  ripples: [],
  links: [],
  notebooks: {},
  sessions: [],
  words: [],
  habit: DEFAULT_HABIT,
  settings: DEFAULT_SETTINGS,
  liveFacts: null,
  factsRequested: false,
  factsLoading: false,
  notice: '',
  storageInfo: '',
  celebrateMessage: '',
  quizState: null,
  lastView: '/today',
  sheetBook: null,
  streakSheetOpen: false,
  lastBackupAt: null,
  backupReminderDismissedUntil: 0,
  autoBackup: {
    supported: isFolderAutoBackupSupported(),
    folderName: null,
    lastAutoBackupAt: null,
  },
  dismissedGoalFor: undefined,

  reloadFromDb: async () => {
    const [
      allFiles,
      habitRec,
      settingsRec,
      cachedFacts,
      profileRec,
      allNotebooks,
      allThreads,
      allRipples,
      allLinks,
      allSessions,
      allWords,
      lastBackupMeta,
      dismissedMeta,
      dismissedGoalMeta,
    ] = await Promise.all([
      db.files.toArray(),
      db.habit.get('default'),
      db.settings.get('default'),
      db.factsCache.get(dayKey()),
      db.profile.get('default'),
      db.notebooks.toArray(),
      db.threads.toArray(),
      db.ripples.toArray(),
      db.links.toArray(),
      db.sessions.toArray(),
      db.words.toArray(),
      db.meta.get(LAST_BACKUP_META_KEY),
      db.meta.get(BACKUP_REMINDER_DISMISSED_KEY),
      db.meta.get(DISMISSED_GOAL_META_KEY),
    ]);

    const fileMap: Record<string, ShelfFileRecord> = {};
    for (const rec of allFiles) {
      if (!rec.deletedAt) fileMap[rec.id] = rec;
    }

    const activeWords = allWords.filter((w) => !w.deletedAt);
    const activeThreads = allThreads.filter((t) => !t.deletedAt);
    const activeRipples = allRipples.filter((r) => !r.deletedAt);
    const activeLinks = allLinks.filter((l) => !l.deletedAt);
    const activeHighlights = threadsToCompatibilityHighlights(activeThreads, activeRipples);
    const activeSessions = allSessions.filter((s) => !s.deletedAt);
    const notebookMap: Record<string, NotebookRecord> = {};
    for (const nb of allNotebooks) {
      if (!nb.deletedAt) {
        notebookMap[nb.bookId] = normalizeNotebookRecord(nb, fileMap[nb.bookId]?.title);
      }
    }

    // Backfill words table from legacy habit.words if needed
    let resolvedWords = activeWords;
    if (!activeWords.length && habitRec?.data?.words?.length) {
      const now = Date.now();
      resolvedWords = habitRec.data.words.map((entry) => ({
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
        deletedAt: null,
      }));
      if (resolvedWords.length) {
        await db.words.bulkPut(resolvedWords);
      }
    }

    const settings = sanitizeSettings(settingsRec?.data || DEFAULT_SETTINGS);
    const baseHabit: HabitData = habitRec?.data
      ? {
          ...DEFAULT_HABIT,
          ...habitRec.data,
          goal: profileRec?.dailyGoal || habitRec.data.goal || DEFAULT_HABIT.goal,
          days: habitRec.data.days || {},
          words: wordsToHabitEntries(resolvedWords),
          quiz: {
            run: habitRec.data.quiz?.run || 0,
            best: habitRec.data.quiz?.best || 0,
          },
        }
      : {
          ...DEFAULT_HABIT,
          goal: profileRec?.dailyGoal || DEFAULT_HABIT.goal,
          words: wordsToHabitEntries(resolvedWords),
        };

    applySettingsToDom(settings);

    const lastBackupAt = typeof lastBackupMeta?.value === 'number' ? lastBackupMeta.value : null;
    const backupReminderDismissedUntil =
      typeof dismissedMeta?.value === 'number' ? dismissedMeta.value : 0;
    const dismissedGoalFor =
      typeof dismissedGoalMeta?.value === 'number' ? dismissedGoalMeta.value : undefined;

    set({
      files: fileMap,
      profile: profileRec && !profileRec.deletedAt ? profileRec : null,
      onboardingOpen: !profileRec || !profileRec.onboardingCompleted,
      highlights: activeHighlights,
      threads: activeThreads,
      ripples: activeRipples,
      links: activeLinks,
      notebooks: notebookMap,
      sessions: activeSessions,
      words: resolvedWords,
      habit: baseHabit,
      settings,
      liveFacts: cachedFacts?.items ?? null,
      lastBackupAt,
      backupReminderDismissedUntil,
      dismissedGoalFor,
    });
  },

  init: async () => {
    if (get().initialized) return;
    try {
      await migrateFromPrototype(db);
      await get().reloadFromDb();
      set({initialized: true});
      await Promise.all([get().refreshStorageInfo(), get().refreshAutoBackup()]);
      void runWeeklyFolderAutoBackupIfDue(db).then((ts) => {
        if (ts) void get().refreshAutoBackup();
      });
    } catch {
      applySettingsToDom(DEFAULT_SETTINGS);
      set({
        initialized: true,
        notice: 'Local storage is unavailable. Files will be kept for this session.',
      });
    }
  },

  refreshAutoBackup: async () => {
    const autoBackup = await getAutoBackupState(db);
    set({autoBackup});
  },

  chooseAutoBackupFolder: async () => {
    const res = await pickAutoBackupFolder(db);
    await get().refreshAutoBackup();
    return res;
  },

  disconnectAutoBackup: async () => {
    await disconnectAutoBackupFolder(db);
    await get().refreshAutoBackup();
  },

  triggerFolderBackupNow: async () => {
    const ts = await runManualFolderBackupNow(db);
    await get().refreshAutoBackup();
    return ts;
  },

  refreshStorageInfo: async () => {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return;
    try {
      const {usage} = await navigator.storage.estimate();
      const persisted = await navigator.storage.persisted?.().catch(() => false);
      const count = Object.keys(get().files).length;
      set({
        storageInfo: count
          ? `${formatSize(usage || 0)} stored${persisted ? ', protected from cleanup' : ''}`
          : '',
      });
    } catch {
      /* Storage details are optional. */
    }
  },

  importFiles: (incomingFiles: File[], defaults?: {catalogPath?: string; shelf?: string}) => {
    requestStoragePersistenceOnce(() => {
      void get().refreshStorageInfo();
    });

    const nextPromise = importQueue
      .catch(() => null)
      .then(async (): Promise<string | null> => {
        if (!get().initialized) await get().init();
        set({notice: 'Adding files…'});
        let latestId: string | null = null;
        let unsaved = 0;

        for (const file of incomingFiles) {
          const id = fileRecordId(file);
          const existing = get().files[id];
          if (existing) {
            latestId = existing.id;
            continue;
          }
          const now = Date.now();
          const fileKind = classifyKind(file);
          const item: ShelfFileRecord = {
            id,
            file,
            kind: fileKind,
            title: basicName(file.name),
            added: now,
            saved: true,
            status: fileKind === 'Books' ? 'reading' : undefined,
            catalogPath: defaults?.catalogPath,
            shelf: defaults?.shelf,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          };

          if (fileKind === 'Books') {
            try {
              const metadata = await loadReadable(file);
              item.title = metadata.title || item.title;
              item.author = metadata.author;
              item.cover = metadata.cover;
              item.wordCount = await estimateBookWordCount(metadata);
            } catch {
              /* Keep the original file available when preview parsing fails. */
            }
          }

          const imageMime = IMAGE_TYPES[ext(file.name)];
          const thumbSource =
            item.cover || (imageMime && imageMime !== 'image/svg+xml' ? file.slice(0, file.size, imageMime) : null);
          const thumb = await createThumbnail(thumbSource);
          if (thumb) item.thumb = thumb;

          try {
            await db.files.put(item);
            await recordChange('files', id, 'upsert');
          } catch {
            item.saved = false;
            unsaved++;
          }

          set((state) => ({
            files: {...state.files, [id]: item},
          }));
          latestId = id;
        }

        set({notice: unsaved ? 'Some files are available for this session only.' : ''});
        await get().refreshStorageInfo();
        return incomingFiles.length === 1 ? latestId : null;
      });

    importQueue = nextPromise;
    return nextPromise;
  },

  updateFileRecord: async (id, patch) => {
    const current = get().files[id];
    if (!current) return;
    const now = Date.now();
    const updated: ShelfFileRecord = {
      ...current,
      ...patch,
      createdAt: current.createdAt || current.added || now,
      updatedAt: now,
    };
    set((state) => ({
      files: {...state.files, [id]: updated},
    }));
    if (updated.saved) {
      await db.files.put(updated);
      await recordChange('files', id, 'upsert');
    }
  },

  setBookStatus: async (id, status) => {
    const current = get().files[id];
    if (!current) return;
    const now = Date.now();
    await get().updateFileRecord(id, {
      status,
      finishedAt: status === 'finished' ? current.finishedAt || now : undefined,
    });
  },

  removeFile: async (id) => {
    const current = get().files[id];
    if (!current) return;
    try {
      // Note: notebooks, highlights, sessions, and words are kept safely even when the file is removed!
      if (current.saved) {
        await db.files.delete(id);
        await recordChange('files', id, 'delete');
      }
      forgetCoverUrl(id);
      set((state) => {
        const next = {...state.files};
        delete next[id];
        return {files: next, notice: ''};
      });
      await get().refreshStorageInfo();
    } catch {
      set({notice: 'Shelf could not remove this file from local storage.'});
    }
  },

  updateSettings: async (patch) => {
    const next = sanitizeSettings({...get().settings, ...patch});
    applySettingsToDom(next);
    set({settings: next});
    try {
      await db.settings.put({id: 'default', data: next});
    } catch {
      /* Settings persistence is optional. */
    }
  },

  saveProfile: async (patch) => {
    requestStoragePersistenceOnce(() => {
      void get().refreshStorageInfo();
    });
    const current = get().profile;
    const now = Date.now();
    const nextProfile: ProfileRecord = {
      id: 'default',
      name: patch.name !== undefined ? patch.name.trim() : current?.name || '',
      avatarEmoji: patch.avatarEmoji !== undefined ? patch.avatarEmoji : current?.avatarEmoji,
      interests: patch.interests !== undefined ? patch.interests : current?.interests || [],
      dailyGoal: patch.dailyGoal !== undefined ? patch.dailyGoal : current?.dailyGoal || get().habit.goal,
      onboardingCompleted:
        patch.onboardingCompleted !== undefined
          ? patch.onboardingCompleted
          : current?.onboardingCompleted ?? true,
      learnFromReading:
        patch.learnFromReading !== undefined
          ? patch.learnFromReading
          : current?.learnFromReading ?? true,
      learnedResetAt:
        patch.learnedResetAt !== undefined ? patch.learnedResetAt : current?.learnedResetAt,
      echoSuggestions:
        patch.echoSuggestions !== undefined
          ? patch.echoSuggestions
          : current?.echoSuggestions ?? true,
      createdAt: current?.createdAt || now,
      updatedAt: now,
      deletedAt: null,
    };

    const nextHabit: HabitData = {
      ...get().habit,
      goal: nextProfile.dailyGoal,
    };

    set({
      profile: nextProfile,
      habit: nextHabit,
      onboardingOpen: !nextProfile.onboardingCompleted,
    });

    try {
      await Promise.all([
        db.profile.put(nextProfile),
        db.habit.put({id: 'default', data: nextHabit}),
        recordChange('profile', 'default', 'upsert'),
      ]);
    } catch {
      /* Profile persistence fallback. */
    }
  },

  setLearnFromReading: async (enabled) => {
    await get().saveProfile({learnFromReading: enabled});
  },

  setEchoSuggestions: async (enabled) => {
    await get().saveProfile({echoSuggestions: enabled});
  },

  forgetLearnedProfile: async () => {
    await get().saveProfile({learnedResetAt: Date.now()});
  },

  setOnboardingOpen: (open) => set({onboardingOpen: open}),

  setSettingsSheetOpen: (open) => set({settingsSheetOpen: open}),

  setGoal: async (minutes) => {
    const next: HabitData = {...get().habit, goal: minutes};
    const currentProfile = get().profile;
    const now = Date.now();
    const nextProfile: ProfileRecord | null = currentProfile
      ? {...currentProfile, dailyGoal: minutes, updatedAt: now}
      : null;

    set({
      habit: next,
      dismissedGoalFor: undefined,
      ...(nextProfile ? {profile: nextProfile} : {}),
    });
    try {
      await db.habit.put({id: 'default', data: next});
      await db.meta.delete(DISMISSED_GOAL_META_KEY);
      if (nextProfile) {
        await db.profile.put(nextProfile);
        await recordChange('profile', 'default', 'upsert');
      }
    } catch {
      /* Habit persistence is optional. */
    }
  },

  dismissGoalSuggestion: async (goalMinutes) => {
    set({dismissedGoalFor: goalMinutes});
    try {
      await db.meta.put({key: DISMISSED_GOAL_META_KEY, value: goalMinutes});
    } catch {
      /* Optional preference. */
    }
  },

  addReadingTick: async (seconds) => {
    const key = dayKey();
    const current = get().habit;
    const wasMet = metGoal(current, key);
    const next: HabitData = {
      ...current,
      days: {
        ...current.days,
        [key]: secondsOn(current.days, key) + seconds,
      },
    };
    const nowMet = metGoal(next, key);
    let celebrateMsg: string | null = null;
    if (!wasMet && nowMet && next.celebrated !== key) {
      next.celebrated = key;
      const days = calculateStreak(next);
      celebrateMsg = `🎉 Daily goal done! ${days > 1 ? `🔥 ${days}-day streak.` : 'Streak started. 🔥'}`;
    }
    set({habit: next});
    if (celebrateMsg) get().celebrate(celebrateMsg);
    try {
      await db.habit.put({id: 'default', data: next});
    } catch {
      /* Habit persistence is optional. */
    }
  },

  upsertSession: async (session) => {
    set((state) => {
      const idx = state.sessions.findIndex((s) => s.id === session.id);
      const next = [...state.sessions];
      if (idx >= 0) next[idx] = session;
      else next.push(session);
      return {sessions: next};
    });
    try {
      await db.sessions.put(session);
      await recordChange('sessions', session.id, 'upsert');
    } catch {
      /* Session persistence is optional. */
    }
  },

  addHighlight: async (input) => {
    const file = get().files[input.bookId];
    const {thread} = await get().createThread({
      bookId: input.bookId,
      bookTitle: file?.title || 'Untitled book',
      anchor: {
        chapter: input.chapter,
        chapterLabel: `Section ${input.chapter + 1}`,
        quote: input.quote,
        prefix: input.prefix,
        suffix: input.suffix,
        blockIndex: input.blockIndex,
        offset: input.offset,
      },
      contextBefore: input.prefix,
      contextAfter: input.suffix,
      color: input.color,
      hasHighlight: input.hasHighlight,
      initialRippleText: input.note,
      writtenAtChapter: input.chapter,
      writtenAtChapterLabel: `Section ${input.chapter + 1}`,
      writtenAtProgress: file?.progress ?? 0,
    });
    return {
      id: thread.id,
      bookId: thread.bookId,
      chapter: thread.anchor.chapter,
      quote: thread.anchor.quote,
      prefix: thread.anchor.prefix,
      suffix: thread.anchor.suffix,
      blockIndex: thread.anchor.blockIndex,
      offset: thread.anchor.offset,
      color: thread.color,
      hasHighlight: thread.hasHighlight !== false,
      note: input.note,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
      deletedAt: null,
    };
  },

  updateHighlight: async (id, patch) => {
    if (patch.color !== undefined || patch.hasHighlight !== undefined) {
      await get().updateThread(id, {
        ...(patch.color !== undefined ? {color: patch.color} : {}),
        ...(patch.hasHighlight !== undefined ? {hasHighlight: patch.hasHighlight} : {}),
      });
    }
    if (patch.note !== undefined) {
      const existingRipples = get().ripples.filter((r) => !r.deletedAt && r.threadId === id);
      if (existingRipples.length > 0 && patch.note.trim()) {
        await get().updateRipple(existingRipples[0].id, patch.note.trim());
      } else if (patch.note.trim()) {
        const thread = get().threads.find((t) => t.id === id);
        await get().addRipple({
          threadId: id,
          text: patch.note.trim(),
          writtenAtChapter: thread?.anchor.chapter ?? 0,
          writtenAtChapterLabel: thread?.anchor.chapterLabel ?? 'Section 1',
          writtenAtProgress: 0,
        });
      }
    }
  },

  deleteHighlight: async (id) => {
    await get().deleteThread(id);
  },

  createThread: async (input) => {
    requestStoragePersistenceOnce(() => {
      void get().refreshStorageInfo();
    });
    const notebook = await get().ensureNotebook(input.bookId, input.bookTitle);
    const now = Date.now();
    const thread: ThreadRecord = {
      id: createUuid(),
      notebookId: notebook.id,
      bookId: input.bookId,
      anchor: input.anchor,
      contextBefore: input.contextBefore,
      contextAfter: input.contextAfter,
      color: input.color,
      hasHighlight: input.hasHighlight !== false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    let ripple: RippleRecord | undefined;
    const trimmed = input.initialRippleText?.trim();
    if (trimmed) {
      ripple = {
        id: createUuid(),
        threadId: thread.id,
        text: trimmed,
        writtenAtChapter: input.writtenAtChapter ?? input.anchor.chapter,
        writtenAtChapterLabel: input.writtenAtChapterLabel || input.anchor.chapterLabel,
        writtenAtProgress: input.writtenAtProgress ?? 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
    }

    set((state) => {
      const nextThreads = [...state.threads, thread];
      const nextRipples = ripple ? [...state.ripples, ripple] : state.ripples;
      return {
        threads: nextThreads,
        ripples: nextRipples,
        highlights: threadsToCompatibilityHighlights(nextThreads, nextRipples),
      };
    });

    try {
      await db.threads.put(thread);
      await recordChange('threads', thread.id, 'upsert');
      if (ripple) {
        await db.ripples.put(ripple);
        await recordChange('ripples', ripple.id, 'upsert');
      }
    } catch {
      /* Thread persistence is optional. */
    }
    return {thread, ripple};
  },

  updateThread: async (id, patch) => {
    const current = get().threads.find((t) => t.id === id);
    if (!current) return;
    const updated: ThreadRecord = {
      ...current,
      ...patch,
      updatedAt: Date.now(),
    };
    set((state) => {
      const nextThreads = state.threads.map((t) => (t.id === id ? updated : t));
      return {
        threads: nextThreads,
        highlights: threadsToCompatibilityHighlights(nextThreads, state.ripples),
      };
    });
    try {
      await db.threads.put(updated);
      await recordChange('threads', id, 'upsert');
    } catch {
      /* Thread update fallback. */
    }
  },

  deleteThread: async (id) => {
    const current = get().threads.find((t) => t.id === id);
    if (!current) return;
    const now = Date.now();
    const tombstoned: ThreadRecord = {...current, deletedAt: now, updatedAt: now};
    const affectedRipples = get().ripples.filter((r) => r.threadId === id);
    const affectedLinks = get().links.filter((l) => l.fromThreadId === id || l.toThreadId === id);

    set((state) => {
      const nextThreads = state.threads.filter((t) => t.id !== id);
      const nextRipples = state.ripples.filter((r) => r.threadId !== id);
      const nextLinks = state.links.filter((l) => l.fromThreadId !== id && l.toThreadId !== id);
      return {
        threads: nextThreads,
        ripples: nextRipples,
        links: nextLinks,
        highlights: threadsToCompatibilityHighlights(nextThreads, nextRipples),
      };
    });

    try {
      await db.threads.put(tombstoned);
      await recordChange('threads', id, 'delete');
      for (const r of affectedRipples) {
        await db.ripples.put({...r, deletedAt: now, updatedAt: now});
        await recordChange('ripples', r.id, 'delete');
      }
      for (const l of affectedLinks) {
        await db.links.put({...l, deletedAt: now, updatedAt: now});
        await recordChange('links', l.id, 'delete');
      }
    } catch {
      /* Thread delete fallback. */
    }
  },

  addRipple: async (input) => {
    requestStoragePersistenceOnce(() => {
      void get().refreshStorageInfo();
    });
    const now = Date.now();
    const record: RippleRecord = {
      id: createUuid(),
      threadId: input.threadId,
      text: input.text.trim(),
      writtenAtChapter: input.writtenAtChapter,
      writtenAtChapterLabel: input.writtenAtChapterLabel,
      writtenAtProgress: input.writtenAtProgress,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const parentThread = get().threads.find((t) => t.id === input.threadId);
    const updatedThread = parentThread ? {...parentThread, updatedAt: now} : null;

    set((state) => {
      const nextRipples = [...state.ripples, record];
      const nextThreads = updatedThread
        ? state.threads.map((t) => (t.id === updatedThread.id ? updatedThread : t))
        : state.threads;
      return {
        ripples: nextRipples,
        threads: nextThreads,
        highlights: threadsToCompatibilityHighlights(nextThreads, nextRipples),
      };
    });

    try {
      await db.ripples.put(record);
      await recordChange('ripples', record.id, 'upsert');
      if (updatedThread) {
        await db.threads.put(updatedThread);
        await recordChange('threads', updatedThread.id, 'upsert');
      }
    } catch {
      /* Ripple persistence fallback. */
    }
    return record;
  },

  updateRipple: async (id, text) => {
    const current = get().ripples.find((r) => r.id === id);
    if (!current) return;
    const updated: RippleRecord = {
      ...current,
      text: text.trim(),
      updatedAt: Date.now(),
    };
    set((state) => {
      const nextRipples = state.ripples.map((r) => (r.id === id ? updated : r));
      return {
        ripples: nextRipples,
        highlights: threadsToCompatibilityHighlights(state.threads, nextRipples),
      };
    });
    try {
      await db.ripples.put(updated);
      await recordChange('ripples', id, 'upsert');
    } catch {
      /* Ripple update fallback. */
    }
  },

  deleteRipple: async (id) => {
    const current = get().ripples.find((r) => r.id === id);
    if (!current) return null;
    const now = Date.now();
    const tombstoned: RippleRecord = {...current, deletedAt: now, updatedAt: now};
    set((state) => {
      const nextRipples = state.ripples.filter((r) => r.id !== id);
      return {
        ripples: nextRipples,
        highlights: threadsToCompatibilityHighlights(state.threads, nextRipples),
      };
    });
    try {
      await db.ripples.put(tombstoned);
      await recordChange('ripples', id, 'delete');
    } catch {
      /* Ripple delete fallback. */
    }
    return tombstoned;
  },

  restoreRipple: async (id) => {
    try {
      const existing = await db.ripples.get(id);
      if (!existing) return;
      const restored: RippleRecord = {
        ...existing,
        deletedAt: null,
        updatedAt: Date.now(),
      };
      await db.ripples.put(restored);
      await recordChange('ripples', id, 'upsert');
      set((state) => {
        const existsInState = state.ripples.some((r) => r.id === id);
        const nextRipples = existsInState
          ? state.ripples.map((r) => (r.id === id ? restored : r))
          : [...state.ripples, restored];
        return {
          ripples: nextRipples,
          highlights: threadsToCompatibilityHighlights(state.threads, nextRipples),
        };
      });
    } catch {
      /* Restore fallback. */
    }
  },

  createThreadLink: async ({fromThreadId, toThreadId, label}) => {
    const now = Date.now();
    const record: ThreadLinkRecord = {
      id: createUuid(),
      fromThreadId,
      toThreadId,
      label: label?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    set((state) => ({
      links: [...state.links, record],
    }));
    try {
      await db.links.put(record);
      await recordChange('links', record.id, 'upsert');
    } catch {
      /* Link persistence fallback. */
    }
    return record;
  },

  deleteThreadLink: async (id) => {
    const current = get().links.find((l) => l.id === id);
    if (!current) return;
    const now = Date.now();
    set((state) => ({
      links: state.links.filter((l) => l.id !== id),
    }));
    try {
      await db.links.put({...current, deletedAt: now, updatedAt: now});
      await recordChange('links', id, 'delete');
    } catch {
      /* Link delete fallback. */
    }
  },

  ensureNotebook: async (bookId, title) => {
    const existing = get().notebooks[bookId];
    if (existing) {
      if (title && existing.title !== title) {
        return get().saveNotebook(bookId, title, existing.freeformJSON, existing.plainText);
      }
      return existing;
    }
    const now = Date.now();
    const emptyDoc = emptyNotebookDoc();
    const nb: NotebookRecord = {
      id: createUuid(),
      bookId,
      title,
      freeformJSON: emptyDoc,
      contentJSON: emptyDoc,
      plainText: '',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    set((state) => ({
      notebooks: {...state.notebooks, [bookId]: nb},
    }));
    try {
      await db.notebooks.put(nb);
      await recordChange('notebooks', nb.id, 'upsert');
    } catch {
      /* Notebook persistence fallback. */
    }
    return nb;
  },

  saveNotebook: async (bookId, title, freeformJSON, plainText) => {
    requestStoragePersistenceOnce();
    const existing = get().notebooks[bookId];
    const now = Date.now();
    const nb: NotebookRecord = {
      id: existing?.id || createUuid(),
      bookId,
      title: title || existing?.title || 'Untitled book',
      freeformJSON,
      contentJSON: freeformJSON,
      plainText,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      deletedAt: null,
    };
    set((state) => ({
      notebooks: {...state.notebooks, [bookId]: nb},
    }));
    try {
      await db.notebooks.put(nb);
      await recordChange('notebooks', nb.id, 'upsert');
    } catch {
      /* Notebook persistence fallback. */
    }
    return nb;
  },

  celebrate: (message) => {
    clearTimeout(celebrateTimer);
    set({celebrateMessage: ''});
    requestAnimationFrame(() => {
      set({celebrateMessage: message});
    });
    celebrateTimer = setTimeout(() => {
      set({celebrateMessage: ''});
    }, 4200);
  },

  addWord: async (word) => {
    requestStoragePersistenceOnce();
    const existing = get().words.find(
      (entry) =>
        !entry.deletedAt &&
        entry.term.toLowerCase() === word.term.trim().toLowerCase() &&
        (entry.bookId || '') === (word.bookId || ''),
    );
    if (existing) {
      return existing;
    }
    const now = Date.now();
    const record: WordRecord = {
      id: createUuid(),
      term: word.term.trim(),
      kind: word.kind,
      meaning: word.meaning.trim(),
      origin: word.origin,
      context: word.context,
      bookId: word.bookId,
      chapter: word.chapter,
      status: 'learning',
      added: now,
      box: 0,
      due: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const nextWords = [...get().words, record];
    const nextHabit: HabitData = {
      ...get().habit,
      words: wordsToHabitEntries(nextWords),
    };
    set({words: nextWords, habit: nextHabit});
    try {
      await Promise.all([
        db.words.put(record),
        db.habit.put({id: 'default', data: nextHabit}),
        recordChange('words', record.id, 'upsert'),
      ]);
    } catch {
      /* Word bank persistence is optional. */
    }
    return record;
  },

  updateWord: async (id, patch) => {
    const now = Date.now();
    const nextWords = get().words.map((w) => (w.id === id ? {...w, ...patch, updatedAt: now} : w));
    const updated = nextWords.find((w) => w.id === id);
    const nextHabit: HabitData = {
      ...get().habit,
      words: wordsToHabitEntries(nextWords),
    };
    set({words: nextWords, habit: nextHabit});
    try {
      if (updated) {
        await db.words.put(updated);
        await recordChange('words', id, 'upsert');
      }
      await db.habit.put({id: 'default', data: nextHabit});
    } catch {
      /* Word update fallback. */
    }
  },

  deleteWord: async (id) => {
    const target = get().words.find((w) => w.id === id);
    if (!target) return;
    const now = Date.now();
    const tombstoned: WordRecord = {...target, deletedAt: now, updatedAt: now};
    const nextWords = get().words.filter((w) => w.id !== id);
    const nextHabit: HabitData = {
      ...get().habit,
      words: wordsToHabitEntries(nextWords),
    };
    set({words: nextWords, habit: nextHabit});
    try {
      await Promise.all([
        db.words.put(tombstoned),
        db.habit.put({id: 'default', data: nextHabit}),
        recordChange('words', id, 'delete'),
      ]);
    } catch {
      /* Word delete fallback. */
    }
  },

  reviewWord: async (termOrId, knewIt) => {
    const now = Date.now();
    let changedWord: WordRecord | undefined;
    const nextWords = get().words.map((word) => {
      if (word.id !== termOrId && word.term !== termOrId) return word;
      const currentBox = word.box || 0;
      const schedule = computeReviewSchedule(currentBox, knewIt, now);
      const status = nextWordStatus(currentBox, knewIt, word.status);
      changedWord = {
        ...word,
        box: schedule.box,
        due: schedule.due,
        status,
        updatedAt: now,
      };
      return changedWord;
    });
    const nextHabit: HabitData = {
      ...get().habit,
      words: wordsToHabitEntries(nextWords),
    };
    set({words: nextWords, habit: nextHabit});
    try {
      if (changedWord) {
        await db.words.put(changedWord);
        await recordChange('words', changedWord.id, 'upsert');
      }
      await db.habit.put({id: 'default', data: nextHabit});
    } catch {
      /* Word bank persistence is optional. */
    }
  },

  ensureQuizQuestion: () => {
    if (!get().quizState) {
      set({quizState: generateQuizQuestion(get().liveFacts, [])});
    }
  },

  answerQuiz: async (year) => {
    const q = get().quizState;
    if (!q || q.answered !== null) return;
    const right = year === q.fact.year;
    const current = get().habit;
    const run = right ? current.quiz.run + 1 : 0;
    const best = Math.max(current.quiz.best, run);
    const nextHabit: HabitData = {...current, quiz: {run, best}};
    set({
      quizState: {...q, answered: year},
      habit: nextHabit,
    });
    try {
      await db.habit.put({id: 'default', data: nextHabit});
    } catch {
      /* Quiz stats persistence is optional. */
    }
  },

  nextQuizQuestion: () => {
    const prev = get().quizState;
    set({quizState: generateQuizQuestion(get().liveFacts, prev?.used || [])});
  },

  loadTodayFacts: async () => {
    if (get().factsRequested) return;
    set({factsRequested: true, factsLoading: true});
    const key = dayKey();
    try {
      const cached = await db.factsCache.get(key);
      if (cached?.items?.length) {
        set((state) => ({
          liveFacts: cached.items,
          factsLoading: false,
          quizState:
            state.quizState?.answered === null ? generateQuizQuestion(cached.items, []) : state.quizState,
        }));
        return;
      }
      const items = await fetchLiveFacts();
      await db.factsCache.put({key, items});
      set((state) => ({
        liveFacts: items,
        factsLoading: false,
        quizState: !state.quizState ? generateQuizQuestion(items, []) : state.quizState,
      }));
    } catch {
      set({factsLoading: false});
      /* Offline fallback is handled seamlessly in HistoryFacts. */
    }
  },

  openBookSheet: (book) => set({sheetBook: book}),

  setStreakSheetOpen: (open) => set({streakSheetOpen: open}),

  setLastView: (view) => set({lastView: view}),

  setNotice: (notice) => set({notice}),

  exportBackup: async (includeBookFiles) => {
    const res = await exportShelfBackup(db, {includeBookFiles});
    set({lastBackupAt: res.manifest.exportedAt});
    return res;
  },

  restoreBackup: async (blob, mode) => {
    const summary = await importShelfBackup(db, blob, mode);
    await get().reloadFromDb();
    await get().refreshStorageInfo();
    return summary;
  },

  dismissBackupReminder: async () => {
    const until = Date.now() + 7 * 86_400_000;
    set({backupReminderDismissedUntil: until});
    try {
      await db.meta.put({key: BACKUP_REMINDER_DISMISSED_KEY, value: until});
    } catch {
      /* Optional preference. */
    }
  },
}));
