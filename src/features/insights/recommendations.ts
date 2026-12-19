import {CATALOG, CatalogBook} from '../../data/catalog';
import {
  HighlightRecord,
  NotebookRecord,
  RippleRecord,
  SessionRecord,
  ShelfFileRecord,
  ThreadLinkRecord,
  ThreadRecord,
  WishlistRecord,
  WordRecord,
} from '../../db/schema';
import {dayKey, HabitData, metGoal, secondsOn} from '../../lib/habit';
import {
  ReaderProfile,
  resolveBookCatalogEntry,
  resolveBookShelf,
  SHELF_LABELS,
  TopicShelfId,
  windowForHour,
} from './profileEngine';

export interface MoodPick {
  book: CatalogBook;
  reason: string;
}

export interface ReadingMood {
  windowKey: string;
  title: string;
  subtitle: string;
  whyThis: string;
  picks: MoodPick[];
}

export interface WeeklyFivePick {
  id: string;
  title: string;
  author: string;
  source: 'catalog' | 'wishlist';
  catalogBook?: CatalogBook;
  wishlistItem?: WishlistRecord;
  reason: string;
  score: number;
}

export interface JumpBackInPick {
  book: ShelfFileRecord;
  minutesToEndOfChapter: number;
  reason: string;
}

export interface EchoHighlight {
  highlight: HighlightRecord;
  bookTitle: string;
  bookInLibrary: boolean;
  windowLabel: '7 days ago' | '1 month ago' | '1 year ago';
  reason: string;
}

export interface AdaptiveGoalSuggestion {
  kind: 'step-up' | 'step-down';
  currentGoal: number;
  suggestedGoal: number;
  headline: string;
  body: string;
  reason: string;
}

export interface RecapSlide {
  id: string;
  eyebrow: string;
  headline: string;
  metric: string;
  caption: string;
  footer: string;
}

export interface RecapStoryData {
  mode: 'monthly' | 'yearly';
  periodLabel: string;
  personaLabel: string;
  personaEmoji: string;
  slides: RecapSlide[];
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function isoWeekKey(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildFinishedSet(
  files: Record<string, ShelfFileRecord>,
  extraFinishedTitles: string[] = [],
): {paths: Set<string>; titles: Set<string>} {
  const paths = new Set<string>();
  const titles = new Set<string>(extraFinishedTitles.map((t) => t.toLowerCase().trim()));
  for (const f of Object.values(files)) {
    if (!f.deletedAt && f.status === 'finished') {
      if (f.catalogPath) paths.add(f.catalogPath);
      const matched = resolveBookCatalogEntry(f);
      if (matched) paths.add(matched.path);
      titles.add(f.title.toLowerCase().trim());
    }
  }
  return {paths, titles};
}

function isCatalogBookFinished(
  book: CatalogBook,
  finished: {paths: Set<string>; titles: Set<string>},
): boolean {
  return finished.paths.has(book.path) || finished.titles.has(book.title.toLowerCase().trim());
}

export function getReadingMood(
  profile: ReaderProfile,
  catalog: readonly CatalogBook[] = CATALOG,
  finished: {paths: Set<string>; titles: Set<string>} = {paths: new Set(), titles: new Set()},
  now: Date = new Date(),
): ReadingMood {
  const hour = now.getHours();
  const weekday = now.getDay();
  const win = windowForHour(hour);
  const weekdayName = WEEKDAY_NAMES[weekday];
  const windowKey = `${dayKey(now)}-${win}`;

  let title = `${weekdayName} fresh pages`;
  let subtitle = 'Curated for right now on your device.';
  let preferredShelves: TopicShelfId[] = ['classics', 'history'];
  let preferShort = false;

  if (win === 'late-night') {
    title = 'Late-night page-turners';
    subtitle = 'Suspense, twists, and atmospheric reads for quiet hours.';
    preferredShelves = ['thrills', 'myths', 'classics'];
  } else if (weekday === 1 && win === 'morning') {
    title = 'Monday mind expanders';
    subtitle = 'Sharp ideas to kick off the week without heavy energy.';
    preferredShelves = ['mind', 'history'];
    preferShort = true;
  } else if (weekday === 0) {
    title = 'Sunday soul food';
    subtitle = 'Reflective essays, timeless wisdom, and restorative prose.';
    preferredShelves = ['faith', 'mind', 'africa'];
  } else if (win === 'morning') {
    title = `${weekdayName} morning spark`;
    subtitle = 'Short chapters and bright ideas you can read with coffee.';
    preferredShelves = ['mind', 'africa', 'history'];
    preferShort = true;
  } else if (win === 'afternoon') {
    title = `${weekdayName} momentum`;
    subtitle = 'Engaging nonfiction and brisk classics for a mid-day reset.';
    preferredShelves = ['history', 'africa', 'thrills'];
  } else {
    title = `${weekdayName} unwind`;
    subtitle = 'Story-rich picks to trade doom-scrolling for a real chapter.';
    preferredShelves = ['classics', 'myths', 'thrills'];
  }

  const candidates = catalog.filter((entry) => !isCatalogBookFinished(entry, finished));
  const seed = hashString(windowKey);

  const scored = candidates.map((entry, idx) => {
    let score = profile.topicAffinity[entry.shelf] * 2;
    if (preferredShelves.includes(entry.shelf)) {
      score += 6 - preferredShelves.indexOf(entry.shelf);
    }
    if (preferShort && entry.words < 55000) score += 3;
    if (profile.preferredLength === 'short' && entry.words < 50000) score += 2;
    if (profile.preferredLength === 'epic' && entry.words > 120000) score += 2;
    // Slight deterministic rotation per time window
    const jitter = ((seed + idx * 17) % 100) / 100;

    const affinityScore = profile.topicAffinity[entry.shelf];
    let reason = `Because it fits ${title.toLowerCase()}`;
    if (affinityScore >= 3) {
      reason = `Because you engage deeply with ${SHELF_LABELS[entry.shelf]}`;
    } else if (preferShort && entry.words < 50000) {
      reason = `Because it is a crisp ${Math.round(entry.words / profile.wordsPerMinute)}-min style read for this window`;
    }

    return {entry, score: score + jitter, reason};
  });

  scored.sort((a, b) => b.score - a.score);
  const picks = scored.slice(0, 4).map((s) => ({book: s.entry, reason: s.reason}));

  return {
    windowKey,
    title,
    subtitle,
    whyThis: `Picked for ${weekdayName} ${win.replace('-', ' ')} blended with your ${profile.persona.label} profile.`,
    picks,
  };
}

export function getWeeklyFive(
  profile: ReaderProfile,
  catalog: readonly CatalogBook[] = CATALOG,
  wishlist: readonly WishlistRecord[] = [],
  finished: {paths: Set<string>; titles: Set<string>} = {paths: new Set(), titles: new Set()},
  now: Date = new Date(),
): WeeklyFivePick[] {
  const weekKey = isoWeekKey(now);
  const weekHash = hashString(weekKey);
  const results: WeeklyFivePick[] = [];
  const seenTitles = new Set<string>();

  const priorityBonus: Record<WishlistRecord['priority'], number> = {
    'next-up': 6,
    soon: 4,
    someday: 2,
  };

  // Rank wishlist candidates first
  for (const w of wishlist) {
    if (w.deletedAt) continue;
    const normTitle = w.title.toLowerCase().trim();
    if (finished.titles.has(normTitle)) continue;
    if (w.catalogPath && finished.paths.has(w.catalogPath)) continue;

    const matchedCatalog = w.catalogPath
      ? catalog.find((c) => c.path === w.catalogPath)
      : catalog.find((c) => c.title.toLowerCase().trim() === normTitle);
    const shelfScore = matchedCatalog ? profile.topicAffinity[matchedCatalog.shelf] : 0;
    const score = priorityBonus[w.priority] + shelfScore * 1.5 + 3;

    seenTitles.add(normTitle);
    results.push({
      id: `wish:${w.id}`,
      title: w.title,
      author: w.author || matchedCatalog?.author || 'Saved on Wishlist',
      source: 'wishlist',
      catalogBook: matchedCatalog,
      wishlistItem: w,
      reason:
        w.priority === 'next-up'
          ? 'Because you marked it Next up on your wishlist'
          : 'Because you saved it on your wishlist',
      score,
    });
  }

  // Rank catalog books (excluding finished & already added from wishlist)
  catalog.forEach((book, idx) => {
    if (isCatalogBookFinished(book, finished)) return;
    if (seenTitles.has(book.title.toLowerCase().trim())) return;

    const shelfAffinity = profile.topicAffinity[book.shelf];
    let lengthBonus = 0;
    if (profile.preferredLength === 'short' && book.words < 50000) lengthBonus = 3;
    else if (profile.preferredLength === 'medium' && book.words >= 45000 && book.words <= 125000) lengthBonus = 2;
    else if (profile.preferredLength === 'epic' && book.words > 120000) lengthBonus = 3;

    // Deterministic weekly shuffle nudge so picks refresh cleanly each Monday
    const weekRotate = ((weekHash + idx * 31) % 30) / 10;
    const score = shelfAffinity * 2 + lengthBonus + weekRotate;

    let reason = `Because it matches your ${profile.persona.label} mood`;
    if (shelfAffinity >= 3) {
      reason = `Because you keep returning to ${SHELF_LABELS[book.shelf]}`;
    } else if (lengthBonus >= 3) {
      reason = `Because you tend to enjoy ${profile.preferredLength} books like this`;
    } else if (profile.learnFromReading && profile.rankedShelves[0] === book.shelf) {
      reason = `Because ${SHELF_LABELS[book.shelf]} sits near the top of your Shelf`;
    }

    results.push({
      id: `cat:${book.path}`,
      title: book.title,
      author: book.author,
      source: 'catalog',
      catalogBook: book,
      reason,
      score,
    });
  });

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, 5);
}

export function getJumpBackInPick(
  files: Record<string, ShelfFileRecord>,
  profile: ReaderProfile,
): JumpBackInPick | null {
  const candidates = Object.values(files).filter(
    (f) => !f.deletedAt && f.kind === 'Books' && f.status !== 'finished' && f.status !== 'abandoned',
  );
  if (!candidates.length) return null;

  const ranked = candidates
    .map((book) => {
      const shelf = resolveBookShelf(book);
      const affinity = shelf ? profile.topicAffinity[shelf] : 0;
      const recencyHours = book.lastRead ? Math.max(0, (Date.now() - book.lastRead) / 3_600_000) : 9999;
      const recencyBonus = Math.max(0, 6 - recencyHours / 24);
      const progressBonus = book.progress && book.progress > 0 && book.progress < 0.98 ? 4 : 0;
      const score = affinity * 2 + recencyBonus + progressBonus;

      const totalWords = book.wordCount || 60000;
      const sectionCount = Math.max(1, book.sectionCount || 12);
      const avgWordsPerSection = totalWords / sectionCount;
      const chapterFrac = book.position?.fraction ?? 0;
      const remainingSectionWords = Math.max(180, avgWordsPerSection * (1 - chapterFrac));
      const minutesToEndOfChapter = Math.max(
        1,
        Math.ceil(remainingSectionWords / Math.max(80, profile.wordsPerMinute)),
      );

      const reason =
        affinity >= 3 && shelf
          ? `Because ${SHELF_LABELS[shelf]} is one of your top affinities and you are already ${Math.round((book.progress || 0) * 100)}% in`
          : 'Because it is your most active unfinished read';

      return {book, score, minutesToEndOfChapter, reason};
    })
    .sort((a, b) => b.score - a.score);

  const top = ranked[0];
  return {
    book: top.book,
    minutesToEndOfChapter: top.minutesToEndOfChapter,
    reason: top.reason,
  };
}

export function getEchoesHighlight(
  highlights: readonly HighlightRecord[],
  files: Record<string, ShelfFileRecord>,
  notebooks: Record<string, NotebookRecord>,
  nowMs: number = Date.now(),
): EchoHighlight | null {
  const active = highlights.filter((h) => !h.deletedAt && h.quote.trim().length > 0);
  if (!active.length) return null;

  const dayMs = 86_400_000;
  const targets: {targetDays: number; minDays: number; maxDays: number; label: EchoHighlight['windowLabel']}[] = [
    {targetDays: 365, minDays: 340, maxDays: 390, label: '1 year ago'},
    {targetDays: 30, minDays: 24, maxDays: 37, label: '1 month ago'},
    {targetDays: 7, minDays: 5, maxDays: 10, label: '7 days ago'},
  ];

  let best: {hl: HighlightRecord; dist: number; label: EchoHighlight['windowLabel']} | null = null;
  for (const h of active) {
    const ageDays = (nowMs - h.createdAt) / dayMs;
    for (const win of targets) {
      if (ageDays >= win.minDays && ageDays <= win.maxDays) {
        const dist = Math.abs(ageDays - win.targetDays);
        if (!best || dist < best.dist) {
          best = {hl: h, dist, label: win.label};
        }
      }
    }
  }

  if (!best) return null;
  const file = files[best.hl.bookId];
  const nb = notebooks[best.hl.bookId];
  const bookTitle = file?.title || nb?.title || 'Saved reading';

  return {
    highlight: best.hl,
    bookTitle,
    bookInLibrary: Boolean(file && !file.deletedAt),
    windowLabel: best.label,
    reason: `Because you saved this passage ${best.label} and spaced resurfacing strengthens memory`,
  };
}

export function getAdaptiveGoalSuggestion(
  habit: HabitData,
  now: Date = new Date(),
  dismissedGoal?: number,
): AdaptiveGoalSuggestion | null {
  const goalMinutes = habit.goal || 10;
  if (dismissedGoal === goalMinutes) return null;
  const goalSeconds = goalMinutes * 60;

  // Check 14 consecutive completed days >= 150% of goal (excluding today)
  let easyDays = 0;
  for (let i = 1; i <= 14; i++) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const sec = secondsOn(habit.days, dayKey(d));
    if (sec >= goalSeconds * 1.5) {
      easyDays++;
    } else {
      break;
    }
  }

  if (easyDays >= 14 && goalMinutes < 60) {
    const suggested = Math.min(60, goalMinutes + 5);
    return {
      kind: 'step-up',
      currentGoal: goalMinutes,
      suggestedGoal: suggested,
      headline: `Ready to level up to ${suggested} min?`,
      body: `You hit 150%+ of your ${goalMinutes}-minute goal for 14 days straight. Want to bump it to ${suggested} min?`,
      reason: `Because you averaged well past ${Math.round(goalMinutes * 1.5)} min a day for two full weeks`,
    };
  }

  // Check 3 consecutive missed days (excluding today) -> gentle step-down if goal > 5
  let missedDays = 0;
  for (let i = 1; i <= 3; i++) {
    const d = new Date(now.getTime() - i * 86_400_000);
    if (!metGoal(habit, dayKey(d))) {
      missedDays++;
    } else {
      break;
    }
  }

  if (missedDays >= 3 && goalMinutes > 5) {
    const suggested = Math.max(5, goalMinutes - 5);
    return {
      kind: 'step-down',
      currentGoal: goalMinutes,
      suggestedGoal: suggested,
      headline: `Try an easier ${suggested}-min target?`,
      body: 'Busy weeks happen. Switching to a lighter daily goal keeps the habit fun without pressure.',
      reason: 'Because three busy days in a row is a sign to make the bar lighter, not quit',
    };
  }

  return null;
}

export function buildRecapData(params: {
  mode: 'monthly' | 'yearly';
  profile: ReaderProfile;
  sessions: SessionRecord[];
  highlights: HighlightRecord[];
  threads?: ThreadRecord[];
  ripples?: RippleRecord[];
  links?: ThreadLinkRecord[];
  words: WordRecord[];
  files: Record<string, ShelfFileRecord>;
  now?: Date;
}): RecapStoryData {
  const now = params.now ?? new Date();
  const mode = params.mode;
  const startMs =
    mode === 'monthly'
      ? new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      : new Date(now.getFullYear(), 0, 1).getTime();

  const periodLabel =
    mode === 'monthly'
      ? now.toLocaleDateString(undefined, {month: 'long', year: 'numeric'})
      : `${now.getFullYear()} Reading DNA`;

  const periodSessions = params.sessions.filter(
    (s) => !s.deletedAt && s.start >= startMs,
  );
  const periodHighlights = params.highlights.filter(
    (h) => !h.deletedAt && h.createdAt >= startMs,
  );
  const periodWords = params.words.filter(
    (w) => !w.deletedAt && w.createdAt >= startMs,
  );
  const periodFinished = Object.values(params.files).filter(
    (f) => !f.deletedAt && f.status === 'finished' && (f.finishedAt || f.updatedAt || 0) >= startMs,
  );
  const activeThreads = (params.threads || []).filter((t) => !t.deletedAt);
  const periodRipples = (params.ripples || []).filter(
    (r) => !r.deletedAt && r.createdAt >= startMs,
  );
  const periodLinks = (params.links || []).filter(
    (l) => !l.deletedAt && l.createdAt >= startMs,
  );

  const totalMinutes = Math.round(
    periodSessions.reduce((sum, s) => sum + s.activeSeconds, 0) / 60,
  );
  const topShelf = params.profile.rankedShelves[0];
  const topShelfLabel = SHELF_LABELS[topShelf] || 'Curious reads';
  const peakWindowLabel =
    params.profile.readingTimes.peakWindow === 'late-night'
      ? 'Late night'
      : params.profile.readingTimes.peakWindow === 'morning'
        ? 'Morning'
        : params.profile.readingTimes.peakWindow === 'afternoon'
          ? 'Afternoon'
          : 'Evening';

  const slides: RecapSlide[] = [
    {
      id: 'persona',
      eyebrow: periodLabel,
      headline: `${params.profile.persona.emoji} ${params.profile.persona.label}`,
      metric: params.profile.persona.label,
      caption: params.profile.persona.tagline,
      footer: '100% derived on your device',
    },
    {
      id: 'time',
      eyebrow: 'Time spent reading',
      headline: totalMinutes >= 60 ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m` : `${totalMinutes} min`,
      metric: `${periodSessions.length} sessions`,
      caption:
        params.profile.avgSessionMinutes > 0
          ? `Average session: ${params.profile.avgSessionMinutes} min at ~${params.profile.wordsPerMinute} wpm.`
          : 'Every five-minute session stacks up faster than you think.',
      footer: `Current momentum: ${params.profile.currentMomentum}`,
    },
    {
      id: 'shelf',
      eyebrow: 'Your sweet spot',
      headline: topShelfLabel,
      metric: `${periodFinished.length} finished`,
      caption: `Completion style: ${params.profile.completionStyle}. Preferred pace: ${params.profile.preferredLength} books.`,
      footer: params.profile.persona.reasons[0] || 'Shaped by your reading choices',
    },
    {
      id: 'craft',
      eyebrow: 'Collected & learned',
      headline: `${periodHighlights.length} highlights`,
      metric: `${periodWords.length} words saved`,
      caption:
        periodHighlights[0]?.quote
          ? `Memorable line: "${periodHighlights[0].quote.slice(0, 90).trim()}"`
          : 'Select sentences while reading to build your quote bank.',
      footer: `Peak rhythm: ${peakWindowLabel}`,
    },
  ];

  // Your biggest ripple (thread with most ripples in period)
  if (periodRipples.length > 0 && activeThreads.length > 0) {
    const threadById = new Map(activeThreads.map((t) => [t.id, t]));
    const counts = new Map<string, RippleRecord[]>();
    for (const r of periodRipples) {
      if (!threadById.has(r.threadId)) continue;
      const list = counts.get(r.threadId) || [];
      list.push(r);
      counts.set(r.threadId, list);
    }
    let bestThread: ThreadRecord | null = null;
    let bestRipples: RippleRecord[] = [];
    for (const [tId, list] of counts.entries()) {
      if (list.length > bestRipples.length) {
        bestRipples = list;
        bestThread = threadById.get(tId) || null;
      }
    }
    if (bestThread) {
      const chaptersSet = new Set<number>([
        bestThread.anchor.chapter,
        ...bestRipples.map((r) => r.writtenAtChapter),
      ]);
      const minChap = Math.min(...chaptersSet) + 1;
      const maxChap = Math.max(...chaptersSet) + 1;
      const spanLabel =
        minChap === maxChap
          ? `${chaptersSet.size} chapter`
          : `Chapters ${minChap} to ${maxChap} (${chaptersSet.size} chapters)`;
      const bookTitle = params.files[bestThread.bookId]?.title || 'Your reading';
      slides.push({
        id: 'biggest-ripple',
        eyebrow: 'Your biggest ripple',
        headline: `${bestRipples.length} ${bestRipples.length === 1 ? 'ripple' : 'ripples'}`,
        metric: spanLabel,
        caption: `"${bestThread.anchor.quote.trim().slice(0, 110)}${bestThread.anchor.quote.trim().length > 110 ? '...' : ''}"`,
        footer: `In ${bookTitle}`,
      });
    }
  }

  if (periodLinks.length > 0) {
    slides.push({
      id: 'connected-ideas',
      eyebrow: 'Ideas you connected',
      headline: `${periodLinks.length} ${periodLinks.length === 1 ? 'connection' : 'connections'}`,
      metric: `${periodRipples.length} total ripples`,
      caption: 'You wove arguments and echoes together across chapters.',
      footer: 'Ripple Notes',
    });
  }

  return {
    mode,
    periodLabel,
    personaLabel: params.profile.persona.label,
    personaEmoji: params.profile.persona.emoji,
    slides,
  };
}
