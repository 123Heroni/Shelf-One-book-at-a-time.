import {
  HighlightRecord,
  SessionRecord,
  ShelfFileRecord,
  WordRecord,
} from '../db/schema';
import {dayKey} from './habit';

export const DEFAULT_WPM = 230;

export interface BookStats {
  totalSeconds: number;
  sessionsCount: number;
  daysRead: number;
  averageSessionSeconds: number;
  startedAt: number | null;
  lastReadAt: number | null;
  progress: number;
  wordCount: number;
  wordsReadTotal: number;
  userWpm: number;
  estimatedMinutesLeft: number | null;
  highlightsCount: number;
  notesCount: number;
  wordsAddedCount: number;
  wordsMasteredCount: number;
}

export function formatDurationCompact(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return rounded > 0 ? '<1m' : '0m';
}

export function computeUserAverageWpm(sessions: SessionRecord[]): number {
  const active = sessions.filter((s) => !s.deletedAt && s.activeSeconds > 0 && s.wordsRead > 0);
  const totalSeconds = active.reduce((sum, s) => sum + s.activeSeconds, 0);
  const totalWords = active.reduce((sum, s) => sum + s.wordsRead, 0);
  if (totalSeconds < 180 || totalWords < 100) return DEFAULT_WPM;
  const wpm = Math.round(totalWords / (totalSeconds / 60));
  return Math.min(600, Math.max(80, wpm));
}

export function computeBookStats(params: {
  book: ShelfFileRecord;
  sessions: SessionRecord[];
  allSessions?: SessionRecord[];
  highlights: HighlightRecord[];
  words: WordRecord[];
}): BookStats {
  const bookSessions = params.sessions.filter((s) => !s.deletedAt && s.bookId === params.book.id);
  const totalSeconds = bookSessions.reduce((sum, s) => sum + s.activeSeconds, 0);
  const sessionsCount = bookSessions.length;

  const uniqueDays = new Set<string>();
  let earliestStart: number | null = null;
  let latestEnd: number | null = null;

  for (const session of bookSessions) {
    uniqueDays.add(dayKey(new Date(session.start)));
    if (earliestStart === null || session.start < earliestStart) earliestStart = session.start;
    if (latestEnd === null || session.end > latestEnd) latestEnd = session.end;
  }

  const startedAt = earliestStart ?? params.book.added ?? null;
  const lastReadAt = latestEnd ?? params.book.lastRead ?? null;
  const averageSessionSeconds = sessionsCount > 0 ? Math.round(totalSeconds / sessionsCount) : 0;

  const progress = Math.min(1, Math.max(0, params.book.progress ?? 0));
  const wordCount = params.book.wordCount || 0;
  const wordsReadTotal = bookSessions.reduce((sum, s) => sum + s.wordsRead, 0);

  const bookWpm =
    totalSeconds >= 180 && wordsReadTotal >= 100
      ? Math.min(600, Math.max(80, Math.round(wordsReadTotal / (totalSeconds / 60))))
      : computeUserAverageWpm(params.allSessions || params.sessions);

  const remainingWords = wordCount > 0 ? Math.max(0, Math.round(wordCount * (1 - progress))) : 0;
  const estimatedMinutesLeft =
    wordCount > 0 ? (progress >= 0.99 ? 0 : Math.max(1, Math.ceil(remainingWords / bookWpm))) : null;

  const activeHighlights = params.highlights.filter(
    (h) => !h.deletedAt && h.bookId === params.book.id,
  );
  const highlightsCount = activeHighlights.filter((h) => h.hasHighlight).length;
  const notesCount = activeHighlights.filter((h) => Boolean(h.note?.trim())).length;

  const bookWords = params.words.filter((w) => !w.deletedAt && w.bookId === params.book.id);
  const wordsAddedCount = bookWords.length;
  const wordsMasteredCount = bookWords.filter((w) => w.status === 'mastered').length;

  return {
    totalSeconds,
    sessionsCount,
    daysRead: uniqueDays.size,
    averageSessionSeconds,
    startedAt,
    lastReadAt,
    progress,
    wordCount,
    wordsReadTotal,
    userWpm: bookWpm,
    estimatedMinutesLeft,
    highlightsCount,
    notesCount,
    wordsAddedCount,
    wordsMasteredCount,
  };
}

export function formatLibraryStatsLine(params: {
  book: ShelfFileRecord;
  sessions: SessionRecord[];
  words: WordRecord[];
}): string {
  const totalSeconds = params.sessions
    .filter((s) => !s.deletedAt && s.bookId === params.book.id)
    .reduce((sum, s) => sum + s.activeSeconds, 0);
  const pct = Math.round((params.book.progress ?? 0) * 100);
  const wordsCount = params.words.filter((w) => !w.deletedAt && w.bookId === params.book.id).length;

  const parts: string[] = [];
  parts.push(formatDurationCompact(totalSeconds));
  parts.push(`${pct}%`);
  parts.push(`${wordsCount} ${wordsCount === 1 ? 'word' : 'words'}`);
  return parts.join(' · ');
}
