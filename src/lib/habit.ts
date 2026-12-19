import {FACTS} from '../data/facts';

export interface WordBankEntry {
  id?: string;
  term: string;
  kind: 'Expression' | 'Word';
  meaning: string;
  origin?: string;
  context?: string;
  bookId?: string;
  chapter?: number;
  status?: 'learning' | 'mastered';
  added: number;
  box: number;
  due: number;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number | null;
}

export function nextWordStatus(
  currentBox: number,
  knewIt: boolean,
  currentStatus: 'learning' | 'mastered' = 'learning',
): 'learning' | 'mastered' {
  if (!knewIt) return 'learning';
  if (currentStatus === 'mastered' || currentBox >= 5) return 'mastered';
  return 'learning';
}

export interface QuizStats {
  run: number;
  best: number;
}

export interface HabitData {
  goal: number;
  days: Record<string, number>;
  words: WordBankEntry[];
  quiz: QuizStats;
  celebrated: string;
}

export interface HistoryFactItem {
  year: number;
  text: string;
  emoji?: string;
  image?: string;
  link?: string;
  topic?: string;
  offline?: boolean;
}

export interface QuizQuestion {
  fact: HistoryFactItem;
  masked: string;
  choices: number[];
  answered: number | null;
  used: string[];
}

export const REVIEW_GAPS_DAYS = [0, 1, 3, 7, 16, 35] as const;

export const GOAL_OPTIONS: ReadonlyArray<readonly [minutes: number, name: string, line: string]> = [
  [5, 'Snack', 'A page or two. Zero pressure.'],
  [10, 'Chill', 'The sweet spot for most people.'],
  [15, 'Focused', 'A proper chapter a day.'],
  [30, 'Deep dive', 'For when you are locked in.'],
];

export const DEFAULT_HABIT: HabitData = {
  goal: 10,
  days: {},
  words: [],
  quiz: {run: 0, best: 0},
  celebrated: '',
};

export function dayKey(date: Date = new Date()): string {
  return date.toLocaleDateString('en-CA');
}

export function dayOfYear(now: Date = new Date()): number {
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
}

export function secondsOn(days: Record<string, number>, key: string): number {
  return days[key] || 0;
}

export function metGoal(habit: Pick<HabitData, 'days' | 'goal'>, key: string): boolean {
  return secondsOn(habit.days, key) >= habit.goal * 60;
}

export function calculateStreak(
  habit: Pick<HabitData, 'days' | 'goal'>,
  referenceDate: Date = new Date(),
): number {
  const date = new Date(referenceDate);
  if (!metGoal(habit, dayKey(date))) {
    date.setDate(date.getDate() - 1);
  }
  let count = 0;
  while (metGoal(habit, dayKey(date))) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

export function yearLabel(year: number): string {
  return year < 0 ? `${-year} BC` : String(year);
}

export function yearsAgo(year: number, currentYear: number = new Date().getFullYear()): number {
  return currentYear - year;
}

export function offlineFacts(now: Date = new Date()): HistoryFactItem[] {
  const start = dayOfYear(now) % FACTS.length;
  return [...FACTS.slice(start), ...FACTS.slice(0, start)].slice(0, 8).map((fact) => ({
    year: fact.year,
    text: fact.text,
    emoji: fact.emoji,
    offline: true,
  }));
}

export function generateQuizQuestion(
  liveFacts: HistoryFactItem[] | null,
  previousUsed: string[] = [],
  rng: () => number = Math.random,
  currentYear: number = new Date().getFullYear(),
): QuizQuestion {
  const pool: HistoryFactItem[] = [
    ...(liveFacts || []),
    ...FACTS.map((f) => ({year: f.year, text: f.text})),
  ];
  const used = new Set(previousUsed);
  const options = pool.filter((item) => !used.has(item.text));
  const activePool = options.length ? options : pool;
  const fact = activePool[Math.floor(rng() * activePool.length)];
  const span = Math.abs(fact.year) > 1500 ? 60 : 300;
  const choices = new Set<number>([fact.year]);
  const latest = currentYear - 1;

  let attempts = 0;
  while (choices.size < 3 && attempts < 500) {
    attempts++;
    const guess = fact.year + Math.round((rng() * 2 - 1) * span);
    if (guess === 0 || guess > latest || Math.sign(guess) !== Math.sign(fact.year)) continue;
    if ([...choices].every((year) => Math.abs(year - guess) >= Math.max(4, span / 8))) {
      choices.add(guess);
    }
  }

  // Fallback deterministic step if random draws couldn't satisfy spacing
  let fallbackStep = Math.ceil(Math.max(4, span / 8));
  while (choices.size < 3) {
    const candidate = fact.year - fallbackStep;
    if (candidate !== 0 && candidate <= latest && Math.sign(candidate) === Math.sign(fact.year)) {
      choices.add(candidate);
    } else {
      const upCandidate = fact.year + fallbackStep;
      if (upCandidate !== 0 && upCandidate <= latest && Math.sign(upCandidate) === Math.sign(fact.year)) {
        choices.add(upCandidate);
      }
    }
    fallbackStep += Math.ceil(Math.max(4, span / 8));
  }

  const masked = fact.text.replace(new RegExp(`\\b${Math.abs(fact.year)}(\\s?BC)?\\b`, 'g'), '____');
  return {
    fact,
    masked,
    choices: [...choices].sort((a, b) => a - b),
    answered: null,
    used: [...used, fact.text].slice(-30),
  };
}

export function computeReviewSchedule(
  currentBox: number,
  knewIt: boolean,
  nowMs: number = Date.now(),
): {box: number; due: number} {
  const nextBox = knewIt ? Math.min(REVIEW_GAPS_DAYS.length - 1, (currentBox || 0) + 1) : 0;
  const due = nowMs + (knewIt ? REVIEW_GAPS_DAYS[nextBox] * 86400000 : 10 * 60000);
  return {box: nextBox, due};
}

export function getDueWords(words: WordBankEntry[], nowMs: number = Date.now()): WordBankEntry[] {
  return words.filter((word) => word.due <= nowMs);
}
