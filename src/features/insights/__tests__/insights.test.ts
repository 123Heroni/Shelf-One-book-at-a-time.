import {describe, expect, it} from 'vitest';
import {CATALOG} from '../../../data/catalog';
import {
  HighlightRecord,
  NotebookRecord,
  ProfileRecord,
  RippleRecord,
  SessionRecord,
  ShelfFileRecord,
  ThreadLinkRecord,
  ThreadRecord,
  WishlistRecord,
  WordRecord,
} from '../../../db/schema';
import {getBackupPromptReason} from '../../../lib/backup';
import {dayKey, DEFAULT_HABIT, HabitData} from '../../../lib/habit';
import {AFFINITY_WEIGHTS, deriveReaderProfile} from '../profileEngine';
import {
  buildFinishedSet,
  buildRecapData,
  getAdaptiveGoalSuggestion,
  getEchoesHighlight,
  getJumpBackInPick,
  getReadingMood,
  getWeeklyFive,
} from '../recommendations';

function makeBook(overrides: Partial<ShelfFileRecord> & {id: string; title: string}): ShelfFileRecord {
  return {
    file: new File(['abc'], `${overrides.id}.epub`, {type: 'application/epub+zip'}),
    kind: 'Books',
    added: 1000,
    saved: true,
    status: 'reading',
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    ...overrides,
  };
}

function makeHighlight(
  overrides: Partial<HighlightRecord> & {id: string; bookId: string; quote: string},
): HighlightRecord {
  return {
    chapter: 0,
    prefix: '',
    suffix: '',
    blockIndex: 0,
    offset: 0,
    color: 'lime',
    hasHighlight: true,
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    ...overrides,
  };
}

describe('deriveReaderProfile', () => {
  it('computes histograms, WPM, weighted topic affinity, style, and persona on device', () => {
    const now = new Date(2026, 5, 10, 14, 0).getTime(); // Wednesday 2pm
    const historyBook = CATALOG.find((b) => b.shelf === 'history')!;
    const thrillsBook = CATALOG.find((b) => b.shelf === 'thrills')!;

    const files: Record<string, ShelfFileRecord> = {
      b1: makeBook({
        id: 'b1',
        title: historyBook.title,
        catalogPath: historyBook.path,
        shelf: 'history',
        status: 'finished',
        wordCount: 32000,
        finishedAt: now - 86_400_000,
        updatedAt: now - 86_400_000,
      }),
      b2: makeBook({
        id: 'b2',
        title: thrillsBook.title,
        catalogPath: thrillsBook.path,
        shelf: 'thrills',
        status: 'abandoned',
        wordCount: 90000,
        updatedAt: now - 2 * 86_400_000,
      }),
    };

    const sessions: SessionRecord[] = [
      {
        id: 's1',
        bookId: 'b1',
        start: new Date(2026, 5, 9, 22, 15).getTime(), // 10pm Tuesday
        end: new Date(2026, 5, 9, 22, 35).getTime(),
        activeSeconds: 1200,
        wordsRead: 4800,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];

    const highlights: HighlightRecord[] = [
      makeHighlight({
        id: 'h1',
        bookId: 'b1',
        quote: 'History is shaped by small decisions.',
        hasHighlight: true,
        note: 'Great insight',
        createdAt: now - 5000,
      }),
    ];

    const notebooks: Record<string, NotebookRecord> = {
      b1: {
        id: 'nb1',
        bookId: 'b1',
        title: historyBook.title,
        freeformJSON: {type: 'doc', content: []},
        contentJSON: {type: 'doc', content: []},
        plainText: 'Notes on causes and effects.',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    };

    const words: WordRecord[] = [
      {
        id: 'w1',
        term: 'Epoch',
        kind: 'Word',
        meaning: 'A distinctive period of history',
        bookId: 'b1',
        status: 'learning',
        added: now,
        box: 1,
        due: now,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];

    const habitDays: Record<string, number> = {};
    for (let i = 0; i < 6; i++) {
      habitDays[dayKey(new Date(now - i * 86_400_000))] = 900;
    }

    const reader = deriveReaderProfile({
      files,
      sessions,
      highlights,
      notebooks,
      words,
      habit: {...DEFAULT_HABIT, days: habitDays},
      profile: null,
      nowMs: now,
    });

    // Histograms & pace
    expect(reader.readingTimes.peakHour).toBe(22);
    expect(reader.readingTimes.peakWindow).toBe('late-night');
    expect(reader.readingTimes.peakWeekday).toBe(2); // Tuesday
    expect(reader.avgSessionMinutes).toBe(20);
    expect(reader.wordsPerMinute).toBe(240);

    // Exact affinity weights: finished (5) + highlight (3) + sentence note (3) + notebook (3) + word (2) = 16
    expect(reader.topicAffinity.history).toBe(
      AFFINITY_WEIGHTS.finished +
        AFFINITY_WEIGHTS.highlight +
        AFFINITY_WEIGHTS.note +
        AFFINITY_WEIGHTS.note +
        AFFINITY_WEIGHTS.word,
    );
    expect(reader.topicAffinity.thrills).toBe(AFFINITY_WEIGHTS.abandoned);
    expect(reader.rankedShelves[0]).toBe('history');
    expect(reader.completionStyle).toBe('balanced');
    expect(reader.preferredLength).toBe('short');
    expect(reader.currentMomentum).toBe('surging');
    expect(reader.persona.label).toBe('History Detective');
  });

  it('respects learnFromReading=false and learnedResetAt while keeping books & notes safe', () => {
    const now = new Date(2026, 5, 10, 10, 0).getTime();
    const faithBook = CATALOG.find((b) => b.shelf === 'faith')!;
    const baseProfile: ProfileRecord = {
      id: 'default',
      name: 'Joy',
      interests: ['Faith'],
      dailyGoal: 10,
      onboardingCompleted: true,
      learnFromReading: false,
      createdAt: now - 10_000_000,
      updatedAt: now,
      deletedAt: null,
    };

    const files = {
      b1: makeBook({
        id: 'b1',
        title: faithBook.title,
        catalogPath: faithBook.path,
        shelf: 'faith',
        status: 'finished',
        updatedAt: now - 50_000,
      }),
    };

    const paused = deriveReaderProfile({
      files,
      sessions: [
        {
          id: 's1',
          bookId: 'b1',
          start: now - 100_000,
          end: now - 40_000,
          activeSeconds: 600,
          wordsRead: 1200,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ],
      highlights: [makeHighlight({id: 'h1', bookId: 'b1', quote: 'Faith', createdAt: now - 50_000})],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: baseProfile,
      nowMs: now,
    });

    expect(paused.learnFromReading).toBe(false);
    expect(paused.stats.sessionsCount).toBe(0);
    expect(paused.stats.highlightsCount).toBe(0);
    expect(paused.topicAffinity.faith).toBe(2); // Chosen interest baseline only

    // With learning re-enabled after reset, events before learnedResetAt are ignored
    const resetProfile: ProfileRecord = {
      ...baseProfile,
      learnFromReading: true,
      learnedResetAt: now - 1000,
    };
    const afterForget = deriveReaderProfile({
      files,
      sessions: [],
      highlights: [makeHighlight({id: 'h1', bookId: 'b1', quote: 'Faith', createdAt: now - 50_000})],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: resetProfile,
      nowMs: now,
    });
    expect(afterForget.stats.highlightsCount).toBe(0);
    expect(afterForget.stats.finishedCount).toBe(0);
  });

  it('derives Night Owl Novelist and Word Collector personas accurately', () => {
    const now = new Date(2026, 5, 10, 23, 30).getTime();
    const thrillsBook = CATALOG.find((b) => b.shelf === 'thrills')!;
    const nightProfile = deriveReaderProfile({
      files: {
        b1: makeBook({
          id: 'b1',
          title: thrillsBook.title,
          catalogPath: thrillsBook.path,
          shelf: 'thrills',
          status: 'finished',
          updatedAt: now,
        }),
      },
      sessions: [
        {
          id: 's1',
          bookId: 'b1',
          start: new Date(2026, 5, 9, 23, 0).getTime(),
          end: new Date(2026, 5, 9, 23, 20).getTime(),
          activeSeconds: 1200,
          wordsRead: 2500,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ],
      highlights: [],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: null,
      nowMs: now,
    });
    expect(nightProfile.persona.label).toBe('Night Owl Novelist');

    const manyWords: WordRecord[] = Array.from({length: 9}, (_, idx) => ({
      id: `w-${idx}`,
      term: `Term${idx}`,
      kind: 'Word',
      meaning: 'Meaning',
      status: 'learning',
      added: now,
      box: 0,
      due: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }));
    const wordProfile = deriveReaderProfile({
      files: {},
      sessions: [],
      highlights: [],
      notebooks: {},
      words: manyWords,
      habit: DEFAULT_HABIT,
      profile: null,
      nowMs: now,
    });
    expect(wordProfile.persona.label).toBe('Word Collector');
  });
});

describe('recommendations, Mood, Weekly Five, Echoes, and Adaptive Goals', () => {
  it('generates themed Reading Mood cards and excludes finished books', () => {
    const reader = deriveReaderProfile({
      files: {},
      sessions: [],
      highlights: [],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: null,
    });

    const lateNight = getReadingMood(
      reader,
      CATALOG,
      {paths: new Set(), titles: new Set()},
      new Date(2026, 5, 10, 22, 30),
    );
    expect(lateNight.title).toBe('Late-night page-turners');
    expect(lateNight.picks).toHaveLength(4);

    const mondayMorning = getReadingMood(
      reader,
      CATALOG,
      {paths: new Set(), titles: new Set()},
      new Date(2026, 5, 8, 8, 30), // Monday
    );
    expect(mondayMorning.title).toBe('Monday mind expanders');

    const sunday = getReadingMood(
      reader,
      CATALOG,
      {paths: new Set(), titles: new Set()},
      new Date(2026, 5, 7, 15, 0), // Sunday
    );
    expect(sunday.title).toBe('Sunday soul food');
  });

  it('builds Weekly Five from wishlist + catalog excluding finished books with reasons', () => {
    const finishedCatalog = CATALOG[0];
    const files = {
      fin: makeBook({
        id: 'fin',
        title: finishedCatalog.title,
        catalogPath: finishedCatalog.path,
        shelf: finishedCatalog.shelf,
        status: 'finished',
      }),
    };
    const reader = deriveReaderProfile({
      files,
      sessions: [],
      highlights: [],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: null,
    });
    const wishlistCatalogMatch = CATALOG.find((b) => b.shelf === finishedCatalog.shelf && b.path !== finishedCatalog.path)!;
    const wishlist: WishlistRecord[] = [
      {
        id: 'wish-1',
        source: 'catalog',
        title: wishlistCatalogMatch.title,
        author: wishlistCatalogMatch.author,
        catalogPath: wishlistCatalogMatch.path,
        categoryIds: [],
        priority: 'next-up',
        addedAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        deletedAt: null,
      },
    ];
    const finished = buildFinishedSet(files);
    const five = getWeeklyFive(reader, CATALOG, wishlist, finished, new Date(2026, 5, 8));
    expect(five).toHaveLength(5);
    expect(five.some((p) => p.title === finishedCatalog.title)).toBe(false);
    expect(five[0].title).toBe(wishlistCatalogMatch.title);
    for (const item of five) {
      expect(item.reason.startsWith('Because')).toBe(true);
    }
  });

  it('picks Jump Back In highest affinity book and computes minutes to end of section', () => {
    const historyBook = CATALOG.find((b) => b.shelf === 'history')!;
    const mindBook = CATALOG.find((b) => b.shelf === 'mind')!;
    const files = {
      b1: makeBook({
        id: 'b1',
        title: historyBook.title,
        catalogPath: historyBook.path,
        shelf: 'history',
        wordCount: 40000,
        sectionCount: 10,
        progress: 0.4,
        position: {block: 0, offset: 0, atTop: false, fraction: 0.5},
      }),
      b2: makeBook({
        id: 'b2',
        title: mindBook.title,
        catalogPath: mindBook.path,
        shelf: 'mind',
        wordCount: 40000,
        sectionCount: 10,
      }),
    };
    const reader = deriveReaderProfile({
      files,
      sessions: [],
      highlights: [makeHighlight({id: 'h1', bookId: 'b1', quote: 'Past and future'})],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: null,
    });

    const pick = getJumpBackInPick(files, reader);
    expect(pick).not.toBeNull();
    expect(pick!.book.id).toBe('b1');
    // 4000 words per section, 50% done => 2000 words / 230 wpm = 9 min
    expect(pick!.minutesToEndOfChapter).toBe(9);
  });

  it('resurfaces Echoes highlights from 7, 30, or 365 days ago', () => {
    const now = new Date(2026, 5, 10, 12, 0).getTime();
    const sevenDaysAgo = makeHighlight({
      id: 'h7',
      bookId: 'b1',
      quote: 'Memory echoes.',
      createdAt: now - 7 * 86_400_000,
    });
    const echo = getEchoesHighlight(
      [sevenDaysAgo],
      {b1: makeBook({id: 'b1', title: 'Meditations'})},
      {},
      now,
    );
    expect(echo).not.toBeNull();
    expect(echo!.windowLabel).toBe('7 days ago');
    expect(echo!.bookTitle).toBe('Meditations');
  });

  it('suggests +5 min after 14 days >=150% and gentle lower goal after 3 missed days', () => {
    const now = new Date(2026, 5, 15, 12, 0);
    const easyDays: Record<string, number> = {};
    for (let i = 1; i <= 14; i++) {
      easyDays[dayKey(new Date(now.getTime() - i * 86_400_000))] = 960; // 16 min vs 10 min goal (>150%)
    }
    const easyHabit: HabitData = {...DEFAULT_HABIT, goal: 10, days: easyDays};
    const stepUp = getAdaptiveGoalSuggestion(easyHabit, now);
    expect(stepUp?.kind).toBe('step-up');
    expect(stepUp?.suggestedGoal).toBe(15);

    const missedHabit: HabitData = {...DEFAULT_HABIT, goal: 15, days: {}};
    const stepDown = getAdaptiveGoalSuggestion(missedHabit, now);
    expect(stepDown?.kind).toBe('step-down');
    expect(stepDown?.suggestedGoal).toBe(10);

    // Dismissed goal suppresses prompt
    expect(getAdaptiveGoalSuggestion(missedHabit, now, 15)).toBeNull();
  });

  it('triggers backup prompts only at meaningful milestones', () => {
    const now = 1_700_000_000_000;
    expect(
      getBackupPromptReason({
        lastBackupAt: null,
        dismissedUntil: 0,
        booksCount: 1,
        finishedCount: 1,
        notesAndHighlightsCount: 0,
        nowMs: now,
      })?.kind,
    ).toBe('first-finished');

    expect(
      getBackupPromptReason({
        lastBackupAt: null,
        dismissedUntil: 0,
        booksCount: 1,
        finishedCount: 0,
        streakDays: 7,
        notesAndHighlightsCount: 0,
        nowMs: now,
      })?.kind,
    ).toBe('seven-day-streak');

    expect(
      getBackupPromptReason({
        lastBackupAt: null,
        dismissedUntil: 0,
        booksCount: 1,
        finishedCount: 0,
        streakDays: 1,
        notesAndHighlightsCount: 20,
        nowMs: now,
      })?.kind,
    ).toBe('twenty-notes');
  });

  it('builds Monthly Recap and Yearly Reading DNA story slides', () => {
    const now = new Date(2026, 5, 10, 12, 0);
    const reader = deriveReaderProfile({
      files: {},
      sessions: [],
      highlights: [],
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: null,
      nowMs: now.getTime(),
    });
    const monthly = buildRecapData({
      mode: 'monthly',
      profile: reader,
      sessions: [],
      highlights: [],
      words: [],
      files: {},
      now,
    });
    expect(monthly.slides).toHaveLength(4);
    expect(monthly.mode).toBe('monthly');

    const yearly = buildRecapData({
      mode: 'yearly',
      profile: reader,
      sessions: [],
      highlights: [],
      words: [],
      files: {},
      now,
    });
    expect(yearly.periodLabel).toBe('2026 Reading DNA');

    const thread: ThreadRecord = {
      id: 't-big',
      notebookId: 'nb-1',
      bookId: 'b-ripple',
      anchor: {
        chapter: 0,
        chapterLabel: 'Chapter 1',
        quote: 'Ideas evolve when revisited later.',
        prefix: '',
        suffix: '',
        blockIndex: 0,
        offset: 0,
      },
      contextBefore: '',
      contextAfter: '',
      color: 'lime',
      hasHighlight: true,
      createdAt: now.getTime() - 10000,
      updatedAt: now.getTime(),
      deletedAt: null,
    };
    const ripples: RippleRecord[] = [
      {
        id: 'r1',
        threadId: 't-big',
        text: 'First echo in ch 2',
        writtenAtChapter: 1,
        writtenAtChapterLabel: 'Chapter 2',
        writtenAtProgress: 0.3,
        createdAt: now.getTime() - 5000,
        updatedAt: now.getTime() - 5000,
        deletedAt: null,
      },
      {
        id: 'r2',
        threadId: 't-big',
        text: 'Second echo in ch 5',
        writtenAtChapter: 4,
        writtenAtChapterLabel: 'Chapter 5',
        writtenAtProgress: 0.85,
        createdAt: now.getTime() - 2000,
        updatedAt: now.getTime() - 2000,
        deletedAt: null,
      },
    ];
    const links: ThreadLinkRecord[] = [
      {
        id: 'l1',
        fromThreadId: 't-big',
        toThreadId: 't-other',
        label: 'echoes',
        createdAt: now.getTime() - 1000,
        updatedAt: now.getTime() - 1000,
        deletedAt: null,
      },
    ];

    const historyBook = CATALOG.find((b) => b.shelf === 'history')!;
    const rippleProfile = deriveReaderProfile({
      files: {
        'b-ripple': makeBook({
          id: 'b-ripple',
          title: historyBook.title,
          catalogPath: historyBook.path,
          shelf: 'history',
        }),
      },
      sessions: [],
      highlights: [],
      threads: [thread],
      ripples,
      notebooks: {},
      words: [],
      habit: DEFAULT_HABIT,
      profile: null,
      nowMs: now.getTime(),
    });
    expect(AFFINITY_WEIGHTS.ripple).toBe(4);
    expect(rippleProfile.topicAffinity.history).toBe(
      AFFINITY_WEIGHTS.opened + AFFINITY_WEIGHTS.highlight + AFFINITY_WEIGHTS.ripple * 2,
    );

    const withRipples = buildRecapData({
      mode: 'monthly',
      profile: rippleProfile,
      sessions: [],
      highlights: [],
      threads: [thread],
      ripples,
      links,
      words: [],
      files: {
        'b-ripple': makeBook({
          id: 'b-ripple',
          title: 'Ripple Book',
          catalogPath: historyBook.path,
        }),
      },
      now,
    });
    expect(withRipples.slides.map((s) => s.id)).toContain('biggest-ripple');
    expect(withRipples.slides.map((s) => s.id)).toContain('connected-ideas');
  });
});
