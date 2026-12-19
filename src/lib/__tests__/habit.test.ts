import {describe, expect, it} from 'vitest';
import {
  calculateStreak,
  computeReviewSchedule,
  dayKey,
  generateQuizQuestion,
  REVIEW_GAPS_DAYS,
} from '../habit';

describe('streak calculation', () => {
  it('counts consecutive days meeting the daily goal up to today or yesterday', () => {
    const today = new Date(2026, 4, 15, 12, 0, 0);
    const d1 = new Date(2026, 4, 14, 12, 0, 0);
    const d2 = new Date(2026, 4, 13, 12, 0, 0);

    // Goal is 10 min = 600s; today not done yet, yesterday and day before done -> streak 2
    const days: Record<string, number> = {
      [dayKey(d1)]: 600,
      [dayKey(d2)]: 900,
    };
    expect(calculateStreak({goal: 10, days}, today)).toBe(2);

    // Complete today -> streak becomes 3
    days[dayKey(today)] = 600;
    expect(calculateStreak({goal: 10, days}, today)).toBe(3);

    // Break yesterday -> streak becomes 1 (only today)
    days[dayKey(d1)] = 300;
    expect(calculateStreak({goal: 10, days}, today)).toBe(1);
  });
});

describe('quiz decoy generation', () => {
  it('never mixes BC with AD and keeps decoys distinct and in the past', () => {
    for (let i = 0; i < 40; i++) {
      const q = generateQuizQuestion(
        [{year: -49, text: 'In 49 BC Julius Caesar crossed the Rubicon.'}],
        [],
        Math.random,
        2026,
      );
      expect(q.choices).toHaveLength(3);
      expect(q.choices).toContain(q.fact.year);
      const allSameSign = q.choices.every((c) => Math.sign(c) === Math.sign(q.fact.year));
      expect(allSameSign).toBe(true);
      expect(new Set(q.choices).size).toBe(3);
      expect(q.choices.every((c) => c <= 2025 && c !== 0)).toBe(true);
    }
  });
});

describe('spaced repetition', () => {
  it('advances intervals along 1, 3, 7, 16, 35 days and resets on miss', () => {
    const now = 1_700_000_000_000;
    const dayMs = 86_400_000;

    expect(REVIEW_GAPS_DAYS).toEqual([0, 1, 3, 7, 16, 35]);

    const s1 = computeReviewSchedule(0, true, now);
    expect(s1).toEqual({box: 1, due: now + 1 * dayMs});

    const s2 = computeReviewSchedule(1, true, now);
    expect(s2).toEqual({box: 2, due: now + 3 * dayMs});

    const s5 = computeReviewSchedule(4, true, now);
    expect(s5).toEqual({box: 5, due: now + 35 * dayMs});

    const sCapped = computeReviewSchedule(5, true, now);
    expect(sCapped).toEqual({box: 5, due: now + 35 * dayMs});

    const missed = computeReviewSchedule(3, false, now);
    expect(missed).toEqual({box: 0, due: now + 10 * 60_000});
  });
});
