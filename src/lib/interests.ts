import {ShelfDef, ShelfId} from '../data/catalog';

export const ONBOARDING_INTERESTS = [
  'History',
  'Finance',
  'Personal development',
  'Faith',
  'Science',
  'Fiction',
  'Philosophy',
  'Africa',
  'Business',
  'Psychology',
] as const;

export type InterestTag = (typeof ONBOARDING_INTERESTS)[number];

export const AVATAR_EMOJIS = ['📚', '🌿', '🦊', '🦉', '✨', '🚀', '☕', '🎧', '🌍', '🖋️'] as const;

const INTEREST_TO_SHELVES: Record<string, ShelfId[]> = {
  History: ['history', 'africa'],
  Finance: ['mind', 'quick'],
  'Personal development': ['mind', 'quick'],
  Faith: ['faith', 'mind'],
  Science: ['history', 'mind'],
  Fiction: ['thrills', 'classics', 'myths'],
  Philosophy: ['mind', 'classics'],
  Africa: ['africa', 'history'],
  Business: ['mind', 'history'],
  Psychology: ['mind', 'thrills'],
};

export function orderShelvesByInterests(
  shelves: readonly ShelfDef[],
  interests: readonly string[],
): ShelfDef[] {
  if (!interests.length) return [...shelves];
  const scores = new Map<ShelfId, number>();
  interests.forEach((interest, idx) => {
    const mapped = INTEREST_TO_SHELVES[interest];
    if (!mapped) return;
    const weight = Math.max(1, interests.length - idx);
    mapped.forEach((shelfId, rank) => {
      const bonus = Math.max(1, mapped.length - rank) * weight;
      scores.set(shelfId, (scores.get(shelfId) || 0) + bonus);
    });
  });

  return [...shelves]
    .map((shelf, index) => ({shelf, index, score: scores.get(shelf.id) || 0}))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - a.index))
    .map((entry) => entry.shelf);
}
