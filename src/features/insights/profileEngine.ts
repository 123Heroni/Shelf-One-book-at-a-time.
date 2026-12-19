import {CATALOG, CatalogBook, ShelfId} from '../../data/catalog';
import {
  FinishedRecord,
  HighlightRecord,
  NotebookRecord,
  ProfileRecord,
  RippleRecord,
  SessionRecord,
  ShelfFileRecord,
  ThreadRecord,
  WishlistRecord,
  WordRecord,
} from '../../db/schema';
import {bookFileName} from '../../data/catalog';
import {dayKey, HabitData, secondsOn} from '../../lib/habit';
import {DEFAULT_WPM} from '../../lib/sessionStats';

export type TopicShelfId = Exclude<ShelfId, 'quick'>;
export type ReadingWindow = 'morning' | 'afternoon' | 'evening' | 'late-night';
export type CompletionStyle = 'finisher' | 'sampler' | 'balanced';
export type PreferredLength = 'short' | 'medium' | 'epic';
export type ReadingMomentum = 'surging' | 'steady' | 'building' | 'resting';

export const TOPIC_SHELVES: readonly TopicShelfId[] = [
  'history',
  'africa',
  'mind',
  'thrills',
  'myths',
  'classics',
  'faith',
];

export const SHELF_LABELS: Record<TopicShelfId, string> = {
  history: 'History',
  africa: 'Africa & Diaspora',
  mind: 'Mind & Philosophy',
  thrills: 'Thrills & Adventure',
  myths: 'Myths & Legends',
  classics: 'Classics',
  faith: 'Faith & Meaning',
};

export const INTEREST_SHELF_MAP: Record<string, TopicShelfId[]> = {
  History: ['history', 'africa'],
  Finance: ['mind'],
  'Personal development': ['mind'],
  Faith: ['faith', 'mind'],
  Science: ['history', 'mind'],
  Fiction: ['thrills', 'classics', 'myths'],
  Philosophy: ['mind', 'classics'],
  Africa: ['africa', 'history'],
  Business: ['mind', 'history'],
  Psychology: ['mind', 'thrills'],
};

export const AFFINITY_WEIGHTS = {
  finished: 5,
  ripple: 4,
  highlight: 3,
  note: 3,
  word: 2,
  opened: 1,
  abandoned: -2,
} as const;

export interface PersonaSummary {
  id: string;
  label: string;
  emoji: string;
  tagline: string;
  reasons: string[];
}

export interface ReaderProfile {
  readingTimes: {
    byHour: number[];
    byWeekday: number[];
    peakHour: number | null;
    peakWindow: ReadingWindow;
    peakWeekday: number | null;
  };
  avgSessionMinutes: number;
  wordsPerMinute: number;
  topicAffinity: Record<TopicShelfId, number>;
  rankedShelves: TopicShelfId[];
  completionStyle: CompletionStyle;
  preferredLength: PreferredLength;
  currentMomentum: ReadingMomentum;
  persona: PersonaSummary;
  learnFromReading: boolean;
  stats: {
    sessionsCount: number;
    totalMinutes: number;
    finishedCount: number;
    abandonedCount: number;
    highlightsCount: number;
    notesCount: number;
    wordsCount: number;
  };
}

export interface DeriveProfileInput {
  files: Record<string, ShelfFileRecord>;
  sessions: SessionRecord[];
  highlights: HighlightRecord[];
  threads?: ThreadRecord[];
  ripples?: RippleRecord[];
  notebooks: Record<string, NotebookRecord>;
  words: WordRecord[];
  finished?: FinishedRecord[];
  wishlist?: WishlistRecord[];
  habit: HabitData;
  profile: ProfileRecord | null;
  nowMs?: number;
}

export function windowForHour(hour: number): ReadingWindow {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'late-night';
}

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function resolveBookCatalogEntry(
  book: Pick<ShelfFileRecord, 'title' | 'author' | 'catalogPath' | 'file'>,
  catalog: readonly CatalogBook[] = CATALOG,
): CatalogBook | null {
  if (book.catalogPath) {
    const byPath = catalog.find((c) => c.path === book.catalogPath);
    if (byPath) return byPath;
  }
  const fileName = book.file?.name?.toLowerCase();
  if (fileName) {
    const byFile = catalog.find((c) => bookFileName(c).toLowerCase() === fileName);
    if (byFile) return byFile;
  }
  const normTitle = normalizeTitle(book.title);
  if (!normTitle) return null;
  return (
    catalog.find((c) => {
      const cTitle = normalizeTitle(c.title);
      return cTitle === normTitle || normTitle.includes(cTitle) || cTitle.includes(normTitle);
    }) ?? null
  );
}

export function resolveBookShelf(
  book: Pick<ShelfFileRecord, 'title' | 'author' | 'catalogPath' | 'shelf' | 'file'>,
  catalog: readonly CatalogBook[] = CATALOG,
): TopicShelfId | null {
  if (book.shelf && TOPIC_SHELVES.includes(book.shelf as TopicShelfId)) {
    return book.shelf as TopicShelfId;
  }
  const matched = resolveBookCatalogEntry(book, catalog);
  return matched ? matched.shelf : null;
}

function emptyTopicMap(): Record<TopicShelfId, number> {
  return {
    history: 0,
    africa: 0,
    mind: 0,
    thrills: 0,
    myths: 0,
    classics: 0,
    faith: 0,
  };
}

function derivePersona(params: {
  topicAffinity: Record<TopicShelfId, number>;
  rankedShelves: TopicShelfId[];
  peakWindow: ReadingWindow;
  hasSessions: boolean;
  completionStyle: CompletionStyle;
  preferredLength: PreferredLength;
  wordsCount: number;
  highlightsCount: number;
  notesCount: number;
  finishedCount: number;
}): PersonaSummary {
  const topShelf = params.rankedShelves[0];
  const topScore = params.topicAffinity[topShelf];

  if (params.hasSessions && params.peakWindow === 'late-night' && (topShelf === 'thrills' || topShelf === 'classics' || topShelf === 'myths')) {
    return {
      id: 'night-owl-novelist',
      label: 'Night Owl Novelist',
      emoji: '🦉',
      tagline: 'Best stories hit after dark. You come alive when the world gets quiet.',
      reasons: ['Most of your reading sessions happen late at night', `Drawn toward ${SHELF_LABELS[topShelf]}`],
    };
  }

  if (params.wordsCount >= 8 && params.wordsCount >= params.highlightsCount) {
    return {
      id: 'word-collector',
      label: 'Word Collector',
      emoji: '✨',
      tagline: 'You notice sharp phrasing and build your vocabulary page by page.',
      reasons: [`${params.wordsCount} words and expressions saved to your bank`],
    };
  }

  if ((topShelf === 'history' || topShelf === 'africa') && topScore >= 3) {
    return {
      id: 'history-detective',
      label: 'History Detective',
      emoji: '🧭',
      tagline: 'You chase real stories, turning points, and voices that shaped the world.',
      reasons: [`Strongest pull toward ${SHELF_LABELS[topShelf]}`],
    };
  }

  if ((topShelf === 'mind' || topShelf === 'faith') && topScore >= 3) {
    return {
      id: 'wisdom-seeker',
      label: 'Wisdom Seeker',
      emoji: '🕯️',
      tagline: 'You read to think clearly, slow down, and carry ideas into real life.',
      reasons: [`High affinity for ${SHELF_LABELS[topShelf]}`],
    };
  }

  if (params.preferredLength === 'short' && params.completionStyle === 'finisher' && params.finishedCount >= 1) {
    return {
      id: 'story-sprinter',
      label: 'Story Sprinter',
      emoji: '⚡',
      tagline: 'Crisp reads, clean finishes, zero shelf guilt.',
      reasons: [`Finished ${params.finishedCount} book${params.finishedCount === 1 ? '' : 's'} with a taste for tighter reads`],
    };
  }

  if (topShelf === 'myths' && topScore >= 3) {
    return {
      id: 'myth-weaver',
      label: 'Myth Weaver',
      emoji: '🏛️',
      tagline: 'Legends, epics, and timeless archetypes never lose their spark for you.',
      reasons: ['Drawn to Myths & Legends'],
    };
  }

  if (params.hasSessions && params.peakWindow === 'morning') {
    return {
      id: 'dawn-reader',
      label: 'Dawn Reader',
      emoji: '🌅',
      tagline: 'Pages before notifications. You set the tone early.',
      reasons: ['Your peak reading rhythm starts in the morning'],
    };
  }

  if (params.highlightsCount + params.notesCount >= 5) {
    return {
      id: 'deep-annotator',
      label: 'Margin Thinker',
      emoji: '🖋️',
      tagline: 'Reading is a conversation for you, full of highlights and sharp notes.',
      reasons: [`${params.highlightsCount + params.notesCount} highlights and notes captured`],
    };
  }

  return {
    id: 'curious-explorer',
    label: 'Curious Explorer',
    emoji: '📚',
    tagline: 'Open-minded, flexible, and always one chapter away from a new obsession.',
    reasons: [
      topScore > 0
        ? `Leaning toward ${SHELF_LABELS[topShelf]}`
        : 'Ready to follow whatever sparks curiosity next',
    ],
  };
}

export function deriveReaderProfile(input: DeriveProfileInput): ReaderProfile {
  const now = input.nowMs ?? Date.now();
  const learnFromReading = input.profile?.learnFromReading ?? true;
  const resetAt = input.profile?.learnedResetAt ?? 0;

  const topicAffinity = emptyTopicMap();

  // Seed gentle baseline from explicitly chosen interests
  for (const interest of input.profile?.interests || []) {
    const mapped = INTEREST_SHELF_MAP[interest] || [];
    mapped.forEach((shelfId, idx) => {
      topicAffinity[shelfId] += idx === 0 ? 2 : 1;
    });
  }

  const byHour = Array.from({length: 24}, () => 0);
  const byWeekday = Array.from({length: 7}, () => 0);

  if (!learnFromReading) {
    const rankedShelves = [...TOPIC_SHELVES].sort(
      (a, b) => topicAffinity[b] - topicAffinity[a],
    );
    return {
      readingTimes: {
        byHour,
        byWeekday,
        peakHour: null,
        peakWindow: windowForHour(new Date(now).getHours()),
        peakWeekday: null,
      },
      avgSessionMinutes: 0,
      wordsPerMinute: DEFAULT_WPM,
      topicAffinity,
      rankedShelves,
      completionStyle: 'balanced',
      preferredLength: 'medium',
      currentMomentum: 'building',
      persona: derivePersona({
        topicAffinity,
        rankedShelves,
        peakWindow: windowForHour(new Date(now).getHours()),
        hasSessions: false,
        completionStyle: 'balanced',
        preferredLength: 'medium',
        wordsCount: 0,
        highlightsCount: 0,
        notesCount: 0,
        finishedCount: 0,
      }),
      learnFromReading: false,
      stats: {
        sessionsCount: 0,
        totalMinutes: 0,
        finishedCount: 0,
        abandonedCount: 0,
        highlightsCount: 0,
        notesCount: 0,
        wordsCount: 0,
      },
    };
  }

  const activeSessions = input.sessions.filter(
    (s) => !s.deletedAt && s.start >= resetAt && s.activeSeconds > 0,
  );
  const activeHighlights = input.highlights.filter(
    (h) => !h.deletedAt && h.createdAt >= resetAt,
  );
  const activeNotebooks = Object.values(input.notebooks).filter(
    (n) => !n.deletedAt && n.updatedAt >= resetAt && n.plainText.trim().length > 0,
  );
  const activeWords = input.words.filter((w) => !w.deletedAt && w.createdAt >= resetAt);
  const activeFinished = (input.finished || []).filter(
    (f) => !f.deletedAt && f.finishedAt >= resetAt,
  );

  // Reading hours & WPM
  let totalSessionSeconds = 0;
  let totalSessionWords = 0;
  for (const s of activeSessions) {
    const dt = new Date(s.start);
    byHour[dt.getHours()] += s.activeSeconds;
    byWeekday[dt.getDay()] += s.activeSeconds;
    totalSessionSeconds += s.activeSeconds;
    totalSessionWords += s.wordsRead || 0;
  }

  let peakHour: number | null = null;
  let maxHourVal = 0;
  byHour.forEach((sec, hr) => {
    if (sec > maxHourVal) {
      maxHourVal = sec;
      peakHour = hr;
    }
  });

  let peakWeekday: number | null = null;
  let maxWeekdayVal = 0;
  byWeekday.forEach((sec, wd) => {
    if (sec > maxWeekdayVal) {
      maxWeekdayVal = sec;
      peakWeekday = wd;
    }
  });

  const avgSessionMinutes =
    activeSessions.length > 0
      ? Math.max(1, Math.round(totalSessionSeconds / activeSessions.length / 60))
      : 0;

  const wordsPerMinute =
    totalSessionSeconds >= 180 && totalSessionWords >= 100
      ? Math.min(600, Math.max(80, Math.round(totalSessionWords / (totalSessionSeconds / 60))))
      : DEFAULT_WPM;

  // Topic affinity weighting per book
  const fileList = Object.values(input.files).filter((f) => !f.deletedAt && f.kind === 'Books');
  const shelfCache = new Map<string, TopicShelfId | null>();
  for (const f of fileList) {
    shelfCache.set(f.id, resolveBookShelf(f));
  }

  const finishedBookIds = new Set<string>();
  let finishedCount = 0;
  let abandonedCount = 0;
  let startedCount = 0;

  const engagedWordCounts: {words: number; weight: number}[] = [];

  for (const f of fileList) {
    const shelf = shelfCache.get(f.id);
    const updatedAfterReset = (f.updatedAt || f.added) >= resetAt;
    if (!updatedAfterReset) continue;

    if (f.status === 'finished') {
      finishedCount++;
      finishedBookIds.add(f.id);
      if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.finished;
      if (f.wordCount) engagedWordCounts.push({words: f.wordCount, weight: 3});
    } else if (f.status === 'abandoned') {
      abandonedCount++;
      if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.abandoned;
    } else if ((f.lastRead || 0) >= resetAt || (f.progress || 0) > 0) {
      startedCount++;
      if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.opened;
      if (f.wordCount) engagedWordCounts.push({words: f.wordCount, weight: 1});
    }
  }

  // Also credit FinishedRecord entries if book file was removed
  for (const fin of activeFinished) {
    if (!finishedBookIds.has(fin.bookId)) {
      finishedCount++;
      finishedBookIds.add(fin.bookId);
      const shelf =
        fin.shelf && TOPIC_SHELVES.includes(fin.shelf as TopicShelfId)
          ? (fin.shelf as TopicShelfId)
          : resolveBookShelf({title: fin.title, author: fin.author, file: new File([], '')});
      if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.finished;
    }
  }

  // Sessions open signal for books not counted above
  const sessionBookIds = new Set(activeSessions.map((s) => s.bookId));
  for (const bookId of sessionBookIds) {
    const file = input.files[bookId];
    if (file && !file.deletedAt && !finishedBookIds.has(bookId) && file.status !== 'abandoned') {
      const shelf = shelfCache.get(bookId);
      if (shelf && !(file.lastRead && file.lastRead >= resetAt)) {
        topicAffinity[shelf] += AFFINITY_WEIGHTS.opened;
      }
      if (file.wordCount) engagedWordCounts.push({words: file.wordCount, weight: 1.5});
    }
  }

  const activeThreads = (input.threads || []).filter(
    (t) => !t.deletedAt && t.createdAt >= resetAt,
  );
  const activeRipples = (input.ripples || []).filter(
    (r) => !r.deletedAt && r.createdAt >= resetAt,
  );

  let highlightsCount = 0;
  let notesCount = 0;

  if (input.threads && input.threads.length > 0) {
    const threadBookById = new Map<string, string>();
    for (const t of input.threads) {
      if (!t.deletedAt) threadBookById.set(t.id, t.bookId);
    }
    for (const t of activeThreads) {
      if (t.hasHighlight !== false) {
        highlightsCount++;
        const shelf = shelfCache.get(t.bookId) ?? null;
        if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.highlight;
      }
    }
    for (const r of activeRipples) {
      notesCount++;
      const bId = threadBookById.get(r.threadId);
      const shelf = bId ? shelfCache.get(bId) ?? null : null;
      if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.ripple;
    }
  } else {
    for (const h of activeHighlights) {
      const shelf = shelfCache.get(h.bookId) ?? null;
      if (h.hasHighlight) {
        highlightsCount++;
        if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.highlight;
      }
      if (h.note?.trim()) {
        notesCount++;
        if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.note;
      }
    }
  }

  for (const nb of activeNotebooks) {
    notesCount++;
    const shelf =
      shelfCache.get(nb.bookId) ??
      resolveBookShelf({title: nb.title, file: new File([], '')});
    if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.note;
  }

  for (const w of activeWords) {
    if (w.bookId) {
      const shelf = shelfCache.get(w.bookId) ?? null;
      if (shelf) topicAffinity[shelf] += AFFINITY_WEIGHTS.word;
    }
  }

  // Wishlist subtle positive curiosity signal (+1)
  for (const wish of input.wishlist || []) {
    if (wish.deletedAt || wish.createdAt < resetAt) continue;
    const match = CATALOG.find(
      (c) => c.path === wish.catalogPath || normalizeTitle(c.title) === normalizeTitle(wish.title),
    );
    if (match) topicAffinity[match.shelf] += 1;
  }

  const rankedShelves = [...TOPIC_SHELVES].sort(
    (a, b) => topicAffinity[b] - topicAffinity[a],
  );

  let completionStyle: CompletionStyle = 'balanced';
  if (finishedCount >= 2 && finishedCount >= abandonedCount * 2) {
    completionStyle = 'finisher';
  } else if (abandonedCount >= 2 || (startedCount >= 3 && finishedCount === 0)) {
    completionStyle = 'sampler';
  } else if (finishedCount === 1 && abandonedCount === 0) {
    completionStyle = 'finisher';
  }

  let preferredLength: PreferredLength = 'medium';
  if (engagedWordCounts.length > 0) {
    const totalW = engagedWordCounts.reduce((acc, e) => acc + e.weight, 0);
    const avgWords =
      engagedWordCounts.reduce((acc, e) => acc + e.words * e.weight, 0) / Math.max(1, totalW);
    if (avgWords < 45000) preferredLength = 'short';
    else if (avgWords > 120000) preferredLength = 'epic';
  }

  // Momentum over last 7 days
  let activeDaysLast7 = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(now - i * 86_400_000);
    if (secondsOn(input.habit.days, dayKey(d)) >= 60) {
      activeDaysLast7++;
    }
  }
  const currentMomentum: ReadingMomentum =
    activeDaysLast7 >= 5
      ? 'surging'
      : activeDaysLast7 >= 3
        ? 'steady'
        : activeDaysLast7 >= 1
          ? 'building'
          : 'resting';

  const peakWindow =
    peakHour !== null ? windowForHour(peakHour) : windowForHour(new Date(now).getHours());

  const persona = derivePersona({
    topicAffinity,
    rankedShelves,
    peakWindow,
    hasSessions: activeSessions.length > 0,
    completionStyle,
    preferredLength,
    wordsCount: activeWords.length,
    highlightsCount,
    notesCount,
    finishedCount,
  });

  return {
    readingTimes: {
      byHour,
      byWeekday,
      peakHour,
      peakWindow,
      peakWeekday,
    },
    avgSessionMinutes,
    wordsPerMinute,
    topicAffinity,
    rankedShelves,
    completionStyle,
    preferredLength,
    currentMomentum,
    persona,
    learnFromReading: true,
    stats: {
      sessionsCount: activeSessions.length,
      totalMinutes: Math.round(totalSessionSeconds / 60),
      finishedCount,
      abandonedCount,
      highlightsCount,
      notesCount,
      wordsCount: activeWords.length,
    },
  };
}
