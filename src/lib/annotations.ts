import {HighlightColor, HighlightRecord} from '../db/schema';

export interface SelectionAnchor {
  chapter: number;
  quote: string;
  prefix: string;
  suffix: string;
  blockIndex: number;
  offset: number;
}

export const READER_BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, pre, img, td, dt, dd';

function collectTextNodes(root: Node): {node: Text; start: number; end: number}[] {
  const result: {node: Text; start: number; end: number}[] = [];
  const doc = root.ownerDocument || document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let current = walker.nextNode();
  while (current) {
    const text = current as Text;
    const len = text.nodeValue?.length || 0;
    if (len > 0) {
      result.push({node: text, start: pos, end: pos + len});
      pos += len;
    }
    current = walker.nextNode();
  }
  return result;
}

function getTextOffsetInRoot(root: Node, container: Node, offset: number): number {
  const nodes = collectTextNodes(root);
  if (container.nodeType === Node.TEXT_NODE) {
    const match = nodes.find((n) => n.node === container);
    if (match) return match.start + offset;
  }
  // Container is an element: measure characters before child index `offset`
  const doc = root.ownerDocument || document;
  const r = doc.createRange();
  r.selectNodeContents(root);
  try {
    r.setEnd(container, offset);
    return r.toString().length;
  } catch {
    return 0;
  }
}

function buildRangeFromOffsets(root: Node, startChar: number, endChar: number): Range | null {
  const nodes = collectTextNodes(root);
  if (!nodes.length || endChar <= startChar) return null;

  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;

  for (const entry of nodes) {
    if (!startNode && startChar >= entry.start && startChar <= entry.end) {
      startNode = entry.node;
      startOffset = startChar - entry.start;
    }
    if (endChar >= entry.start && endChar <= entry.end) {
      endNode = entry.node;
      endOffset = endChar - entry.start;
      break;
    }
  }

  if (!startNode || !endNode) return null;
  const doc = root.ownerDocument || document;
  const range = doc.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

export function extractSelectionAnchor(
  container: HTMLElement,
  range: Range,
  chapter: number,
): SelectionAnchor | null {
  const quote = range.toString();
  if (!quote.trim()) return null;

  const fullText = container.textContent || '';
  const globalStart = getTextOffsetInRoot(container, range.startContainer, range.startOffset);
  const globalEnd = globalStart + quote.length;
  const prefix = fullText.slice(Math.max(0, globalStart - 30), globalStart);
  const suffix = fullText.slice(globalEnd, Math.min(fullText.length, globalEnd + 30));

  const blocks = Array.from(container.querySelectorAll(READER_BLOCK_SELECTOR)) as HTMLElement[];
  const startEl =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  const startBlock = startEl?.closest(READER_BLOCK_SELECTOR) as HTMLElement | null;
  const blockIndex = startBlock ? Math.max(0, blocks.indexOf(startBlock)) : 0;
  const offset = startBlock
    ? getTextOffsetInRoot(startBlock, range.startContainer, range.startOffset)
    : globalStart;

  return {
    chapter,
    quote,
    prefix,
    suffix,
    blockIndex,
    offset,
  };
}

export function extractContextAroundRange(
  container: HTMLElement,
  range: Range,
  chars: number = 200,
): {contextBefore: string; contextAfter: string} {
  const quoteLen = range.toString().length;
  const fullText = container.textContent || '';
  const globalStart = getTextOffsetInRoot(container, range.startContainer, range.startOffset);
  const globalEnd = globalStart + quoteLen;
  const beforeRaw = fullText.slice(Math.max(0, globalStart - chars), globalStart);
  const afterRaw = fullText.slice(globalEnd, Math.min(fullText.length, globalEnd + chars));
  return {
    contextBefore: beforeRaw.replace(/\s+/g, ' ').trimStart(),
    contextAfter: afterRaw.replace(/\s+/g, ' ').trimEnd(),
  };
}

function normalizeWhitespaceWithMap(text: string): {
  normalized: string;
  toOriginalStart: number[];
  toOriginalEnd: number[];
} {
  let normalized = '';
  const toOriginalStart: number[] = [];
  const toOriginalEnd: number[] = [];
  let inSpace = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (!inSpace && normalized.length > 0) {
        normalized += ' ';
        toOriginalStart.push(i);
        toOriginalEnd.push(i + 1);
        inSpace = true;
      } else if (inSpace && toOriginalEnd.length > 0) {
        toOriginalEnd[toOriginalEnd.length - 1] = i + 1;
      }
    } else {
      normalized += ch;
      toOriginalStart.push(i);
      toOriginalEnd.push(i + 1);
      inSpace = false;
    }
  }
  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    toOriginalStart.pop();
    toOriginalEnd.pop();
  }
  return {normalized, toOriginalStart, toOriginalEnd};
}

function normalizeFuzzyWithMap(text: string): {
  normalized: string;
  toOriginalStart: number[];
  toOriginalEnd: number[];
} {
  let normalized = '';
  const toOriginalStart: number[] = [];
  const toOriginalEnd: number[] = [];
  let inSpace = false;

  for (let i = 0; i < text.length; i++) {
    const raw = text[i].toLowerCase();
    const mapped =
      raw === '\u2018' || raw === '\u2019'
        ? "'"
        : raw === '\u201c' || raw === '\u201d'
          ? '"'
          : raw;
    if (/[a-z0-9\u00c0-\u024f]/.test(mapped)) {
      normalized += mapped;
      toOriginalStart.push(i);
      toOriginalEnd.push(i + 1);
      inSpace = false;
    } else if (!inSpace && normalized.length > 0) {
      normalized += ' ';
      toOriginalStart.push(i);
      toOriginalEnd.push(i + 1);
      inSpace = true;
    } else if (inSpace && toOriginalEnd.length > 0) {
      toOriginalEnd[toOriginalEnd.length - 1] = i + 1;
    }
  }
  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    toOriginalStart.pop();
    toOriginalEnd.pop();
  }
  return {normalized, toOriginalStart, toOriginalEnd};
}

interface TextToken {
  word: string;
  start: number;
  end: number;
}

function tokenizeWithOffsets(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  const regex = /[A-Za-z0-9\u00c0-\u024f]+/g;
  let match = regex.exec(text);
  while (match) {
    tokens.push({
      word: match[0].toLowerCase(),
      start: match.index,
      end: match.index + match[0].length,
    });
    match = regex.exec(text);
  }
  return tokens;
}

export function resolveHighlightRange(
  container: HTMLElement,
  anchor: Pick<HighlightRecord, 'quote' | 'prefix' | 'suffix' | 'blockIndex' | 'offset'>,
): Range | null {
  const {quote, prefix, suffix, blockIndex, offset} = anchor;
  if (!quote) return null;

  const blocks = Array.from(container.querySelectorAll(READER_BLOCK_SELECTOR)) as HTMLElement[];
  const targetBlock = blocks[blockIndex];

  // 1. Exact check at blockIndex + offset
  if (targetBlock) {
    const blockText = targetBlock.textContent || '';
    if (blockText.slice(offset, offset + quote.length) === quote) {
      const r = buildRangeFromOffsets(targetBlock, offset, offset + quote.length);
      if (r) return r;
    }
    const inBlockIdx = blockText.indexOf(quote);
    if (inBlockIdx >= 0) {
      const r = buildRangeFromOffsets(targetBlock, inBlockIdx, inBlockIdx + quote.length);
      if (r) return r;
    }
  }

  // 2. W3C TextQuoteSelector match across container with prefix/suffix scoring
  const fullText = container.textContent || '';
  const exactCandidates: number[] = [];
  let searchFrom = 0;
  while (searchFrom <= fullText.length) {
    const idx = fullText.indexOf(quote, searchFrom);
    if (idx < 0) break;
    exactCandidates.push(idx);
    searchFrom = idx + Math.max(1, quote.length);
  }

  if (exactCandidates.length > 0) {
    let bestIdx = exactCandidates[0];
    let bestScore = -1;
    const tailPrefix = prefix.slice(-16);
    const headSuffix = suffix.slice(0, 16);

    for (const idx of exactCandidates) {
      let score = 0;
      const before = fullText.slice(Math.max(0, idx - prefix.length), idx);
      const after = fullText.slice(idx + quote.length, idx + quote.length + suffix.length);
      if (tailPrefix && before.endsWith(tailPrefix)) score += 4;
      else if (prefix && before.includes(prefix.slice(-8))) score += 2;
      if (headSuffix && after.startsWith(headSuffix)) score += 4;
      else if (suffix && after.includes(suffix.slice(0, 8))) score += 2;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    const r = buildRangeFromOffsets(container, bestIdx, bestIdx + quote.length);
    if (r) return r;
  }

  // 3. Normalized whitespace fallback for minor layout/spacing differences
  const normQuote = quote.replace(/\s+/g, ' ').trim();
  if (!normQuote) return null;
  const {normalized, toOriginalStart, toOriginalEnd} = normalizeWhitespaceWithMap(fullText);
  const normCandidates: number[] = [];
  let normFrom = 0;
  while (normFrom <= normalized.length) {
    const idx = normalized.indexOf(normQuote, normFrom);
    if (idx < 0) break;
    normCandidates.push(idx);
    normFrom = idx + Math.max(1, normQuote.length);
  }

  if (normCandidates.length > 0) {
    const normPrefix = prefix.replace(/\s+/g, ' ').trim().slice(-12);
    const normSuffix = suffix.replace(/\s+/g, ' ').trim().slice(0, 12);
    let chosen = normCandidates[0];
    let bestScore = -1;
    for (const idx of normCandidates) {
      let score = 0;
      if (normPrefix && normalized.slice(Math.max(0, idx - 20), idx).includes(normPrefix)) score += 2;
      if (
        normSuffix &&
        normalized.slice(idx + normQuote.length, idx + normQuote.length + 20).includes(normSuffix)
      ) {
        score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        chosen = idx;
      }
    }
    const origStart = toOriginalStart[chosen];
    const origEnd = toOriginalEnd[chosen + normQuote.length - 1];
    if (origStart !== undefined && origEnd !== undefined) {
      return buildRangeFromOffsets(container, origStart, origEnd);
    }
  }

  // 4. Case/punctuation-insensitive normalized match for quote variations
  const fuzzyQuote = normalizeFuzzyWithMap(quote).normalized;
  if (fuzzyQuote.length >= 6) {
    const fuzzyDoc = normalizeFuzzyWithMap(fullText);
    const fuzzyIdx = fuzzyDoc.normalized.indexOf(fuzzyQuote);
    if (fuzzyIdx >= 0) {
      const origStart = fuzzyDoc.toOriginalStart[fuzzyIdx];
      const origEnd = fuzzyDoc.toOriginalEnd[fuzzyIdx + fuzzyQuote.length - 1];
      if (origStart !== undefined && origEnd !== undefined) {
        const r = buildRangeFromOffsets(container, origStart, origEnd);
        if (r) return r;
      }
    }
  }

  // 5. Ordered token-window match for minor word edits or edition diffs
  const quoteTokens = tokenizeWithOffsets(quote).map((t) => t.word);
  if (quoteTokens.length >= 3) {
    const docTokens = tokenizeWithOffsets(fullText);
    if (docTokens.length >= quoteTokens.length) {
      const minMatched = Math.ceil(quoteTokens.length * 0.72);
      const maxWindowSpan = Math.ceil(quoteTokens.length * 1.45) + 2;
      let bestScore = 0;
      let bestStartOffset = -1;
      let bestEndOffset = -1;

      for (let i = 0; i < docTokens.length; i++) {
        if (docTokens[i].word !== quoteTokens[0] && docTokens[i].word !== quoteTokens[1]) {
          continue;
        }
        let qIdx = 0;
        let matched = 0;
        let lastMatchedDocIdx = i;
        const limit = Math.min(docTokens.length, i + maxWindowSpan);
        for (let dIdx = i; dIdx < limit && qIdx < quoteTokens.length; dIdx++) {
          const docWord = docTokens[dIdx].word;
          const lookahead = quoteTokens.indexOf(docWord, qIdx);
          if (lookahead >= 0 && lookahead - qIdx <= 2) {
            matched += 1;
            qIdx = lookahead + 1;
            lastMatchedDocIdx = dIdx;
          }
        }
        if (matched >= minMatched && matched > bestScore) {
          bestScore = matched;
          bestStartOffset = docTokens[i].start;
          bestEndOffset = docTokens[lastMatchedDocIdx].end;
        }
      }

      if (bestStartOffset >= 0 && bestEndOffset > bestStartOffset) {
        return buildRangeFromOffsets(container, bestStartOffset, bestEndOffset);
      }
    }
  }

  return null;
}

export function clearHighlightsFromDom(container: HTMLElement): void {
  const marks = Array.from(container.querySelectorAll('mark[data-highlight-id]'));
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  }
}

export interface RippleDomMeta {
  rippleCount: number;
  hasLaterRipple: boolean;
}

function wrapRangeTextNodes(
  range: Range,
  highlight: HighlightRecord,
  onTapHighlight: (highlight: HighlightRecord, target: HTMLElement) => void,
  rippleMeta?: RippleDomMeta,
): void {
  const doc = range.startContainer.ownerDocument || document;
  const root = range.commonAncestorContainer;

  const textSlices: {node: Text; start: number; end: number}[] = [];
  if (root.nodeType === Node.TEXT_NODE) {
    const text = root as Text;
    if (range.endOffset > range.startOffset) {
      textSlices.push({node: text, start: range.startOffset, end: range.endOffset});
    }
  } else {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      const text = current as Text;
      const len = text.nodeValue?.length || 0;
      if (len > 0 && range.intersectsNode(text)) {
        const start = text === range.startContainer ? range.startOffset : 0;
        const end = text === range.endContainer ? range.endOffset : len;
        if (end > start) {
          textSlices.push({node: text, start, end});
        }
      }
      current = walker.nextNode();
    }
  }

  const rippleCount = rippleMeta?.rippleCount ?? (highlight.note ? 1 : 0);
  const hasLaterRipple = rippleMeta?.hasLaterRipple ?? false;

  for (let sliceIdx = 0; sliceIdx < textSlices.length; sliceIdx++) {
    const slice = textSlices[sliceIdx];
    let targetNode = slice.node;
    if (slice.end < (targetNode.nodeValue?.length || 0)) {
      targetNode.splitText(slice.end);
    }
    if (slice.start > 0) {
      targetNode = targetNode.splitText(slice.start);
    }

    const mark = doc.createElement('mark');
    mark.setAttribute('data-highlight-id', highlight.id);
    mark.setAttribute('data-thread-id', highlight.id);
    mark.setAttribute('data-color', highlight.hasHighlight ? highlight.color : 'note');
    if (highlight.note || rippleCount > 0) {
      mark.setAttribute('data-has-note', 'true');
    }
    if (hasLaterRipple && sliceIdx === textSlices.length - 1) {
      mark.setAttribute('data-has-later-ripple', 'true');
    }
    if (rippleCount >= 3) {
      mark.setAttribute('data-deep-thread', 'true');
    }
    mark.tabIndex = 0;
    mark.setAttribute('role', 'button');
    mark.setAttribute(
      'aria-label',
      rippleCount > 0
        ? `Highlighted passage with ${rippleCount} ${rippleCount === 1 ? 'note' : 'ripples'}: ${highlight.quote.slice(0, 60)}`
        : `Highlighted passage: ${highlight.quote.slice(0, 60)}`,
    );
    mark.addEventListener('click', (event) => {
      event.stopPropagation();
      onTapHighlight(highlight, mark);
    });
    mark.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        onTapHighlight(highlight, mark);
      }
    });

    const parent = targetNode.parentNode;
    if (parent) {
      parent.replaceChild(mark, targetNode);
      mark.appendChild(targetNode);
    }
  }
}

export function applyHighlightsToDom(
  container: HTMLElement,
  highlights: HighlightRecord[],
  onTapHighlight: (highlight: HighlightRecord, target: HTMLElement) => void,
  rippleMetaById?: ReadonlyMap<string, RippleDomMeta>,
): void {
  clearHighlightsFromDom(container);
  const active = highlights.filter((h) => !h.deletedAt);
  for (const h of active) {
    const range = resolveHighlightRange(container, h);
    if (range) {
      wrapRangeTextNodes(range, h, onTapHighlight, rippleMetaById?.get(h.id));
    }
  }
}

export const HIGHLIGHT_COLORS: ReadonlyArray<{id: HighlightColor; label: string; hex: string}> = [
  {id: 'lime', label: 'Lime', hex: '#d7eea2'},
  {id: 'yellow', label: 'Yellow', hex: '#f4df82'},
  {id: 'blue', label: 'Blue', hex: '#90caf9'},
  {id: 'pink', label: 'Pink', hex: '#f4a9c7'},
];

export function extractFirstWordOrTerm(raw: string): string {
  const cleaned = raw.trim().replace(/[’']s$/i, '');
  const first = cleaned.split(/\s+/)[0] || '';
  return first.replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ’-]+$/g, '');
}

export function extractSentenceContext(range: Range): string {
  const startEl =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  const blockText = (startEl?.closest('p, li, blockquote, td, dd')?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
  const quote = range.toString().trim();
  if (!blockText) return quote.slice(0, 180);
  const sentence =
    blockText
      .split(/(?<=[.!?])\s+/)
      .find((part) => quote && part.toLowerCase().includes(quote.toLowerCase())) || blockText;
  return sentence.length > 200 ? `${sentence.slice(0, 197)}...` : sentence;
}
