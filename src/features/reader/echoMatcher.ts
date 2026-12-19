import type {RippleRecord, ThreadRecord} from '../../db/schema';

export const ECHO_SCORE_THRESHOLD = 0.28;
export const MIN_SHARED_TERMS = 2;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'into', 'your', 'about',
  'have', 'has', 'had', 'were', 'was', 'are', 'but', 'not', 'you', 'they', 'their',
  'them', 'then', 'than', 'what', 'when', 'where', 'which', 'while', 'will', 'would',
  'could', 'should', 'there', 'here', 'been', 'being', 'some', 'more', 'most', 'only',
  'other', 'over', 'such', 'very', 'just', 'like', 'also', 'even', 'much', 'many',
  'made', 'make', 'each', 'those', 'these', 'because', 'before', 'after', 'through',
  'between', 'under', 'again', 'once', 'both', 'does', 'did', 'done', 'down', 'away',
  'well', 'back', 'still', 'upon', 'chapter', 'page', 'note', 'book', 'read',
]);

export interface EchoCandidateThread {
  id: string;
  chapter: number;
  chapterLabel: string;
  quote: string;
  text: string;
}

export interface EchoMatch {
  threadId: string;
  chapter: number;
  chapterLabel: string;
  quote: string;
  paragraphIndex: number;
  score: number;
  matchedTerms: string[];
}

export function tokenizeEchoTerms(text: string): string[] {
  return (text.toLowerCase().match(/[a-z\u00c0-\u024f]{3,}/g) || []).filter(
    (word) => !STOPWORDS.has(word),
  );
}

export function buildEchoCandidates(
  threads: readonly ThreadRecord[],
  ripples: readonly RippleRecord[],
  currentChapter: number,
): EchoCandidateThread[] {
  const ripplesByThread = new Map<string, string[]>();
  for (const r of ripples) {
    if (r.deletedAt) continue;
    const list = ripplesByThread.get(r.threadId) || [];
    list.push(r.text);
    ripplesByThread.set(r.threadId, list);
  }

  return threads
    .filter((t) => !t.deletedAt && t.anchor.chapter < currentChapter)
    .map((t) => {
      const notes = ripplesByThread.get(t.id) || [];
      return {
        id: t.id,
        chapter: t.anchor.chapter,
        chapterLabel: t.anchor.chapterLabel || `Chapter ${t.anchor.chapter + 1}`,
        quote: t.anchor.quote,
        text: `${t.anchor.quote} ${notes.join(' ')}`.trim(),
      };
    });
}

function buildTfVector(terms: readonly string[], idf: Map<string, number>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const term of terms) {
    counts.set(term, (counts.get(term) || 0) + 1);
  }
  const vec = new Map<string, number>();
  const len = terms.length || 1;
  for (const [term, count] of counts.entries()) {
    const weight = (count / len) * (idf.get(term) || 1);
    vec.set(term, weight);
  }
  return vec;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): {score: number; shared: string[]} {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const shared: string[] = [];

  for (const [term, valA] of a.entries()) {
    normA += valA * valA;
    const valB = b.get(term);
    if (valB !== undefined) {
      dot += valA * valB;
      shared.push(term);
    }
  }
  for (const valB of b.values()) {
    normB += valB * valB;
  }

  if (!dot || !normA || !normB) return {score: 0, shared: []};
  return {score: dot / (Math.sqrt(normA) * Math.sqrt(normB)), shared};
}

export function findEchoSuggestion(
  paragraphs: readonly string[],
  candidates: readonly EchoCandidateThread[],
  threshold: number = ECHO_SCORE_THRESHOLD,
): EchoMatch | null {
  const cleanParagraphs = paragraphs
    .map((p, index) => ({index, terms: tokenizeEchoTerms(p)}))
    .filter((p) => p.terms.length >= 4);

  const cleanCandidates = candidates
    .map((c) => ({candidate: c, terms: tokenizeEchoTerms(c.text)}))
    .filter((c) => c.terms.length >= 2);

  if (cleanParagraphs.length === 0 || cleanCandidates.length === 0) {
    return null;
  }

  const allDocs = [
    ...cleanParagraphs.map((p) => p.terms),
    ...cleanCandidates.map((c) => c.terms),
  ];
  const df = new Map<string, number>();
  for (const terms of allDocs) {
    const unique = new Set(terms);
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const totalDocs = allDocs.length;
  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (count + 1)) + 1);
  }

  const paraVectors = cleanParagraphs.map((p) => ({
    index: p.index,
    vec: buildTfVector(p.terms, idf),
  }));
  const candVectors = cleanCandidates.map((c) => ({
    candidate: c.candidate,
    vec: buildTfVector(c.terms, idf),
  }));

  let best: EchoMatch | null = null;

  for (const p of paraVectors) {
    for (const c of candVectors) {
      const {score, shared} = cosineSimilarity(p.vec, c.vec);
      if (shared.length < MIN_SHARED_TERMS || score < threshold) continue;
      if (!best || score > best.score) {
        best = {
          threadId: c.candidate.id,
          chapter: c.candidate.chapter,
          chapterLabel: c.candidate.chapterLabel,
          quote: c.candidate.quote,
          paragraphIndex: p.index,
          score: Math.round(score * 1000) / 1000,
          matchedTerms: shared,
        };
      }
    }
  }

  return best;
}
