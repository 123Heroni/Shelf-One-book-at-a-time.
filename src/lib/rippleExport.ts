import type {
  NotebookRecord,
  RippleRecord,
  ThreadLinkRecord,
  ThreadRecord,
  WordRecord,
} from '../db/schema';
import {triggerFileDownload} from './files';

export type RippleExportOrder = 'statement' | 'timeline';

export interface BuildNotebookExportInput {
  bookTitle: string;
  author?: string;
  notebook?: NotebookRecord | null;
  threads: readonly ThreadRecord[];
  ripples: readonly RippleRecord[];
  links: readonly ThreadLinkRecord[];
  words?: readonly WordRecord[];
  readDatesLabel?: string;
  timeSpentLabel?: string;
  order?: RippleExportOrder;
  includeContext?: boolean;
}

function slugTitleForFilename(title: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean || 'Book';
}

export function getRippleNotesFilename(
  bookTitle: string,
  extension: 'md' | 'txt' | 'json',
): string {
  return `${slugTitleForFilename(bookTitle)} - Ripple Notes.${extension}`;
}

export function sortThreadsForNotebook(threads: readonly ThreadRecord[]): ThreadRecord[] {
  return [...threads]
    .filter((t) => !t.deletedAt)
    .sort((a, b) => {
      if (a.anchor.chapter !== b.anchor.chapter) return a.anchor.chapter - b.anchor.chapter;
      if (a.anchor.blockIndex !== b.anchor.blockIndex) return a.anchor.blockIndex - b.anchor.blockIndex;
      if (a.anchor.offset !== b.anchor.offset) return a.anchor.offset - b.anchor.offset;
      return a.createdAt - b.createdAt;
    });
}

function groupRipplesByThread(ripples: readonly RippleRecord[]): Map<string, RippleRecord[]> {
  const map = new Map<string, RippleRecord[]>();
  for (const r of ripples) {
    if (r.deletedAt) continue;
    const list = map.get(r.threadId) || [];
    list.push(r);
    map.set(r.threadId, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.createdAt - b.createdAt);
  }
  return map;
}

function activeLinksForBook(
  links: readonly ThreadLinkRecord[],
  threadIds: Set<string>,
): ThreadLinkRecord[] {
  return links
    .filter((l) => !l.deletedAt && threadIds.has(l.fromThreadId) && threadIds.has(l.toThreadId))
    .sort((a, b) => a.createdAt - b.createdAt);
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function buildNotebookMarkdown(input: BuildNotebookExportInput): string {
  const order = input.order || 'statement';
  const includeContext = Boolean(input.includeContext);
  const threads = sortThreadsForNotebook(input.threads);
  const threadById = new Map(threads.map((t) => [t.id, t]));
  const threadIds = new Set(threads.map((t) => t.id));
  const ripplesByThread = groupRipplesByThread(input.ripples);
  const activeRipples = input.ripples
    .filter((r) => !r.deletedAt && threadIds.has(r.threadId))
    .sort((a, b) => a.createdAt - b.createdAt);
  const links = activeLinksForBook(input.links, threadIds);
  const activeWords = (input.words || []).filter((w) => !w.deletedAt);
  const thoughts = (input.notebook?.plainText || '').trim();

  const lines: string[] = [];
  lines.push(`# ${input.bookTitle} - Ripple Notes`);
  if (input.author) {
    lines.push(`By ${input.author}`);
  }
  lines.push('');

  const metaParts: string[] = [
    `${threads.length} ${threads.length === 1 ? 'statement' : 'statements'}`,
    `${activeRipples.length} ${activeRipples.length === 1 ? 'ripple' : 'ripples'}`,
    `${links.length} ${links.length === 1 ? 'connection' : 'connections'}`,
  ];
  if (activeWords.length > 0) {
    metaParts.push(`${activeWords.length} ${activeWords.length === 1 ? 'word' : 'words'}`);
  }
  if (input.readDatesLabel) metaParts.push(input.readDatesLabel);
  if (input.timeSpentLabel) metaParts.push(input.timeSpentLabel);

  lines.push(metaParts.join(' | '));
  lines.push('');

  if (order === 'timeline') {
    lines.push('## Timeline of ripples');
    lines.push('');
    if (activeRipples.length === 0) {
      lines.push('_No ripples recorded yet._');
      lines.push('');
    } else {
      for (const ripple of activeRipples) {
        const parent = threadById.get(ripple.threadId);
        if (!parent) continue;
        const writtenLoc = ripple.writtenAtChapterLabel || `Chapter ${ripple.writtenAtChapter + 1}`;
        const anchorLoc = parent.anchor.chapterLabel || `Chapter ${parent.anchor.chapter + 1}`;
        lines.push(`### ${writtenLoc} (${formatShortDate(ripple.createdAt)})`);
        lines.push('');
        lines.push(`> "${parent.anchor.quote.trim()}" (${anchorLoc})`);
        if (includeContext && (parent.contextBefore || parent.contextAfter)) {
          lines.push(`>`);
          lines.push(`> Context: ...${parent.contextBefore} [${parent.anchor.quote.trim()}] ${parent.contextAfter}...`);
        }
        lines.push('');
        lines.push(ripple.text.trim());
        lines.push('');
      }
    }
  } else {
    lines.push('## Statements & Ripples');
    lines.push('');
    if (threads.length === 0) {
      lines.push('_No highlighted statements yet._');
      lines.push('');
    } else {
      threads.forEach((thread, idx) => {
        const anchorLoc = thread.anchor.chapterLabel || `Chapter ${thread.anchor.chapter + 1}`;
        lines.push(`### ${idx + 1}. ${anchorLoc}`);
        lines.push('');
        lines.push(`> "${thread.anchor.quote.trim()}"`);
        if (includeContext && (thread.contextBefore || thread.contextAfter)) {
          const before = thread.contextBefore.trim();
          const after = thread.contextAfter.trim();
          lines.push('');
          lines.push(`Context: ${before ? `...${before} ` : ''}[${thread.anchor.quote.trim()}]${after ? ` ${after}...` : ''}`);
        }
        lines.push('');

        const threadRipples = ripplesByThread.get(thread.id) || [];
        if (threadRipples.length > 0) {
          for (const ripple of threadRipples) {
            const loc = ripple.writtenAtChapterLabel || `Chapter ${ripple.writtenAtChapter + 1}`;
            lines.push(`- **From ${loc}** (${formatShortDate(ripple.createdAt)}): ${ripple.text.trim()}`);
          }
          lines.push('');
        }

        const relatedLinks = links.filter(
          (l) => l.fromThreadId === thread.id || l.toThreadId === thread.id,
        );
        if (relatedLinks.length > 0) {
          for (const link of relatedLinks) {
            const isOut = link.fromThreadId === thread.id;
            const other = threadById.get(isOut ? link.toThreadId : link.fromThreadId);
            if (!other) continue;
            const rel = link.label ? link.label : 'linked to';
            const snippet = other.anchor.quote.trim().slice(0, 72);
            lines.push(`- Connected (${rel}): "${snippet}${other.anchor.quote.trim().length > 72 ? '...' : ''}"`);
          }
          lines.push('');
        }
      });
    }
  }

  if (links.length > 0) {
    lines.push('## Connected Ideas');
    lines.push('');
    for (const link of links) {
      const from = threadById.get(link.fromThreadId);
      const to = threadById.get(link.toThreadId);
      if (!from || !to) continue;
      const relation = link.label || 'connects to';
      lines.push(
        `- "${from.anchor.quote.trim()}" -> [${relation}] -> "${to.anchor.quote.trim()}"`,
      );
    }
    lines.push('');
  }

  if (thoughts) {
    lines.push('## My thoughts');
    lines.push('');
    lines.push(thoughts);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function buildNotebookText(input: BuildNotebookExportInput): string {
  const order = input.order || 'statement';
  const includeContext = Boolean(input.includeContext);
  const threads = sortThreadsForNotebook(input.threads);
  const threadById = new Map(threads.map((t) => [t.id, t]));
  const threadIds = new Set(threads.map((t) => t.id));
  const ripplesByThread = groupRipplesByThread(input.ripples);
  const activeRipples = input.ripples
    .filter((r) => !r.deletedAt && threadIds.has(r.threadId))
    .sort((a, b) => a.createdAt - b.createdAt);
  const links = activeLinksForBook(input.links, threadIds);
  const thoughts = (input.notebook?.plainText || '').trim();

  const lines: string[] = [];
  lines.push(`${input.bookTitle} - Ripple Notes`);
  if (input.author) lines.push(`Author: ${input.author}`);
  lines.push(
    `Summary: ${threads.length} statements, ${activeRipples.length} ripples, ${links.length} connections`,
  );
  lines.push('');

  if (order === 'timeline') {
    lines.push('TIMELINE OF RIPPLES');
    lines.push('');
    for (const ripple of activeRipples) {
      const parent = threadById.get(ripple.threadId);
      if (!parent) continue;
      const writtenLoc = ripple.writtenAtChapterLabel || `Chapter ${ripple.writtenAtChapter + 1}`;
      const anchorLoc = parent.anchor.chapterLabel || `Chapter ${parent.anchor.chapter + 1}`;
      lines.push(`[${writtenLoc} | ${formatShortDate(ripple.createdAt)}]`);
      lines.push(`Statement (${anchorLoc}): "${parent.anchor.quote.trim()}"`);
      if (includeContext && (parent.contextBefore || parent.contextAfter)) {
        lines.push(`Context: ${parent.contextBefore} [${parent.anchor.quote.trim()}] ${parent.contextAfter}`);
      }
      lines.push(`Note: ${ripple.text.trim()}`);
      lines.push('');
    }
  } else {
    lines.push('STATEMENTS & RIPPLES');
    lines.push('');
    threads.forEach((thread, idx) => {
      const anchorLoc = thread.anchor.chapterLabel || `Chapter ${thread.anchor.chapter + 1}`;
      lines.push(`${idx + 1}. [${anchorLoc}] "${thread.anchor.quote.trim()}"`);
      if (includeContext && (thread.contextBefore || thread.contextAfter)) {
        lines.push(`   Context: ${thread.contextBefore} [${thread.anchor.quote.trim()}] ${thread.contextAfter}`);
      }
      const threadRipples = ripplesByThread.get(thread.id) || [];
      for (const ripple of threadRipples) {
        const loc = ripple.writtenAtChapterLabel || `Chapter ${ripple.writtenAtChapter + 1}`;
        lines.push(`   - From ${loc} (${formatShortDate(ripple.createdAt)}): ${ripple.text.trim()}`);
      }
      lines.push('');
    });
  }

  if (links.length > 0) {
    lines.push('CONNECTED IDEAS');
    for (const link of links) {
      const from = threadById.get(link.fromThreadId);
      const to = threadById.get(link.toThreadId);
      if (!from || !to) continue;
      lines.push(`- "${from.anchor.quote.trim()}" -> (${link.label || 'linked to'}) -> "${to.anchor.quote.trim()}"`);
    }
    lines.push('');
  }

  if (thoughts) {
    lines.push('MY THOUGHTS');
    lines.push(thoughts);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function buildNotebookJson(input: BuildNotebookExportInput): string {
  const threads = sortThreadsForNotebook(input.threads);
  const threadIds = new Set(threads.map((t) => t.id));
  const ripples = input.ripples
    .filter((r) => !r.deletedAt && threadIds.has(r.threadId))
    .sort((a, b) => a.createdAt - b.createdAt);
  const links = activeLinksForBook(input.links, threadIds);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      bookTitle: input.bookTitle,
      author: input.author || null,
      notebook: input.notebook
        ? {
            id: input.notebook.id,
            title: input.notebook.title,
            freeformJSON: input.notebook.freeformJSON,
            plainText: input.notebook.plainText,
          }
        : null,
      threads,
      ripples,
      links,
    },
    null,
    2,
  );
}

export async function shareOrDownloadTextFile(params: {
  filename: string;
  content: string;
  mimeType: string;
  title: string;
}): Promise<'shared' | 'downloaded'> {
  const file = new File([params.content], params.filename, {type: params.mimeType});
  const navWithShare =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & {canShare?: (data: ShareData) => boolean})
      : null;

  if (
    navWithShare &&
    typeof navWithShare.share === 'function' &&
    typeof navWithShare.canShare === 'function' &&
    navWithShare.canShare({files: [file]})
  ) {
    try {
      await navWithShare.share({
        title: params.title,
        files: [file],
      });
      return 'shared';
    } catch {
      /* Fall back to browser download if share sheet is dismissed. */
    }
  }

  triggerFileDownload(file);
  return 'downloaded';
}
