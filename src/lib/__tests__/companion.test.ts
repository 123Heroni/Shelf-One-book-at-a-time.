import {describe, expect, it} from 'vitest';
import {
  DEFAULT_SETTINGS,
  HighlightRecord,
  NotebookRecord,
  ProfileRecord,
  SessionRecord,
  ShelfDatabase,
  ShelfFileRecord,
  WordRecord,
} from '../../db/schema';
import {
  applyHighlightsToDom,
  extractSelectionAnchor,
  resolveHighlightRange,
} from '../annotations';
import {
  exportShelfBackup,
  importShelfBackup,
  inspectShelfBackup,
  shouldShowBackupReminder,
} from '../backup';
import {nextWordStatus} from '../habit';
import {orderShelvesByInterests} from '../interests';
import {sanitizeNotebookPasteHtml, tiptapJsonToMarkdown} from '../notebookUtils';
import {computeBookStats, DEFAULT_WPM, formatDurationCompact, formatLibraryStatsLine} from '../sessionStats';

function createMockShelfDb() {
  const stores: Record<string, Map<string, unknown>> = {
    files: new Map(),
    profile: new Map(),
    sessions: new Map(),
    highlights: new Map(),
    notebooks: new Map(),
    threads: new Map(),
    ripples: new Map(),
    links: new Map(),
    words: new Map(),
    wishlist: new Map(),
    categories: new Map(),
    badges: new Map(),
    lookups: new Map(),
    finished: new Map(),
    habit: new Map(),
    settings: new Map(),
    factsCache: new Map(),
    meta: new Map(),
  };

  function makeTable<T extends Record<string, unknown>>(name: string, keyField: string = 'id') {
    const map = stores[name];
    return {
      toArray: async () => [...map.values()] as T[],
      get: async (k: string) => map.get(k) as T | undefined,
      put: async (item: T) => {
        const k = String(item[keyField]);
        map.set(k, item);
        return k;
      },
      bulkPut: async (items: T[]) => {
        for (const item of items) {
          map.set(String(item[keyField]), item);
        }
      },
      clear: async () => {
        map.clear();
      },
      count: async () => map.size,
    };
  }

  const db = {
    files: makeTable('files'),
    profile: makeTable('profile'),
    sessions: makeTable('sessions'),
    highlights: makeTable('highlights'),
    notebooks: makeTable('notebooks'),
    threads: makeTable('threads'),
    ripples: makeTable('ripples'),
    links: makeTable('links'),
    words: makeTable('words'),
    wishlist: makeTable('wishlist'),
    categories: makeTable('categories'),
    badges: makeTable('badges'),
    lookups: makeTable('lookups'),
    finished: makeTable('finished'),
    habit: makeTable('habit'),
    settings: makeTable('settings'),
    factsCache: makeTable('factsCache', 'key'),
    meta: makeTable('meta', 'key'),
    transaction: async (_mode: string, _tables: unknown[], fn: () => Promise<void>) => {
      await fn();
    },
  };

  return {db: db as unknown as ShelfDatabase, stores};
}

describe('highlight TextQuoteSelector anchoring and DOM wrapping', () => {
  it('anchors with 30-char context and survives whitespace/inline tag shifts', () => {
    const container = document.createElement('div');
    container.innerHTML =
      '<p>First paragraph has calm reading here.</p><p>Second paragraph repeats calm reading there and continues.</p>';

    const secondP = container.querySelectorAll('p')[1];
    const range = document.createRange();
    const textNode = secondP.firstChild!;
    const idx = (textNode.textContent || '').indexOf('calm reading');
    range.setStart(textNode, idx);
    range.setEnd(textNode, idx + 'calm reading'.length);

    const anchor = extractSelectionAnchor(container, range, 0);
    expect(anchor).not.toBeNull();
    expect(anchor!.quote).toBe('calm reading');
    expect(anchor!.prefix.length).toBeLessThanOrEqual(30);
    expect(anchor!.suffix.length).toBeLessThanOrEqual(30);
    expect(anchor!.blockIndex).toBe(1);

    // Simulate layout/markup change: wrap a word in <em> and shift block index
    container.innerHTML =
      '<p>Extra intro block added.</p><p>First paragraph has calm reading here.</p><p>Second paragraph   repeats <em>calm</em> reading there and continues.</p>';

    const resolved = resolveHighlightRange(container, {
      ...anchor!,
      blockIndex: 99,
      offset: 0,
    });
    expect(resolved).not.toBeNull();
    expect(resolved!.toString().replace(/\s+/g, ' ')).toBe('calm reading');

    // Verify applyHighlightsToDom wraps with <mark> safely and matches the second occurrence
    const hl: HighlightRecord = {
      id: 'hl-1',
      bookId: 'book-1',
      chapter: 0,
      quote: anchor!.quote,
      prefix: anchor!.prefix,
      suffix: anchor!.suffix,
      blockIndex: 99,
      offset: 0,
      color: 'yellow',
      hasHighlight: true,
      note: 'Great phrase',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };

    applyHighlightsToDom(container, [hl], () => {});
    const marks = container.querySelectorAll('mark[data-highlight-id="hl-1"]');
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].getAttribute('data-color')).toBe('yellow');
    expect(marks[0].getAttribute('data-has-note')).toBe('true');
    const markedText = Array.from(marks)
      .map((m) => m.textContent)
      .join('')
      .replace(/\s+/g, ' ');
    expect(markedText).toBe('calm reading');
  });
});

describe('backup export and restore (.shelf zip)', () => {
  it('round-trips profile, books, notebooks, highlights, sessions, words across merge and replace', async () => {
    const {db} = createMockShelfDb();
    const now = Date.now();

    const profile: ProfileRecord = {
      id: 'default',
      name: 'Joy',
      avatarEmoji: '📚',
      interests: ['History', 'Science'],
      dailyGoal: 15,
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const book: ShelfFileRecord = {
      id: '["odyssey.epub",5,1]',
      file: new File(['hello'], 'odyssey.epub', {type: 'application/epub+zip'}),
      kind: 'Books',
      title: 'The Odyssey',
      author: 'Homer',
      added: now,
      saved: true,
      progress: 0.4,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const freeformDoc = {
      type: 'doc',
      content: [{type: 'paragraph', content: [{type: 'text', text: 'Journey home'}]}],
    };
    const notebook: NotebookRecord = {
      id: 'nb-1',
      bookId: book.id,
      title: 'The Odyssey',
      freeformJSON: freeformDoc,
      contentJSON: freeformDoc,
      plainText: 'Journey home',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const word: WordRecord = {
      id: 'w-1',
      term: 'Odyssey',
      kind: 'Word',
      meaning: 'A long eventful journey',
      bookId: book.id,
      status: 'learning',
      added: now,
      box: 1,
      due: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await db.profile.put(profile);
    await db.files.put(book);
    await db.notebooks.put(notebook);
    await db.words.put(word);
    await db.settings.put({id: 'default', data: DEFAULT_SETTINGS});

    // Export with book files
    const {blob} = await exportShelfBackup(db, {includeBookFiles: true});
    const manifest = await inspectShelfBackup(blob);
    expect(manifest.counts.books).toBe(1);
    expect(manifest.counts.notebooks).toBe(1);
    expect(manifest.includeBookFiles).toBe(true);

    // Restore into a second DB containing another existing notebook via merge
    const {db: targetDb} = createMockShelfDb();
    await targetDb.notebooks.put({
      id: 'nb-existing',
      bookId: 'other-book',
      title: 'Existing Book',
      freeformJSON: {type: 'doc', content: []},
      contentJSON: {type: 'doc', content: []},
      plainText: 'Kept during merge',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const mergeSummary = await importShelfBackup(targetDb, blob, 'merge');
    expect(mergeSummary.restored.files).toBe(1);
    expect(await targetDb.notebooks.count()).toBe(2);
    expect((await targetDb.profile.get('default'))?.name).toBe('Joy');
    const restoredFile = await targetDb.files.get(book.id);
    expect(restoredFile?.file.name).toBe('odyssey.epub');

    // Replace wipes non-backup records
    const replaceSummary = await importShelfBackup(targetDb, blob, 'replace');
    expect(replaceSummary.restored.notebooks).toBe(1);
    expect(await targetDb.notebooks.count()).toBe(1);
  });

  it('triggers backup reminder only after 30 days when user has 3+ books or 10+ notes', () => {
    const now = 1_700_000_000_000;
    expect(
      shouldShowBackupReminder({
        nowMs: now,
        lastBackupAt: null,
        dismissedUntil: 0,
        booksCount: 2,
        notesAndHighlightsCount: 4,
      }),
    ).toBe(false);

    expect(
      shouldShowBackupReminder({
        nowMs: now,
        lastBackupAt: null,
        dismissedUntil: 0,
        booksCount: 3,
        notesAndHighlightsCount: 0,
      }),
    ).toBe(true);

    expect(
      shouldShowBackupReminder({
        nowMs: now,
        lastBackupAt: now - 5 * 86_400_000,
        dismissedUntil: 0,
        booksCount: 5,
        notesAndHighlightsCount: 12,
      }),
    ).toBe(false);
  });
});

describe('interests ordering, session stats, word mastery, and notebook utils', () => {
  it('orders Discover shelves by selected interests', () => {
    const shelves = [
      {id: 'thrills' as const, title: 'Thrills', description: ''},
      {id: 'africa' as const, title: 'Africa & Diaspora', description: ''},
      {id: 'history' as const, title: 'History', description: ''},
    ];
    const ordered = orderShelvesByInterests(shelves, ['History', 'Africa']);
    expect(ordered.map((s) => s.id)).toEqual(['history', 'africa', 'thrills']);
  });

  it('computes per-book stats, WPM, and library stats line', () => {
    const book: ShelfFileRecord = {
      id: 'b1',
      file: new File([''], 'b1.epub'),
      kind: 'Books',
      title: 'Book One',
      added: 1000,
      saved: true,
      progress: 0.5,
      wordCount: 10000,
    };
    const sessions: SessionRecord[] = [
      {
        id: 's1',
        bookId: 'b1',
        start: new Date(2026, 4, 1, 9, 0).getTime(),
        end: new Date(2026, 4, 1, 9, 10).getTime(),
        activeSeconds: 600,
        wordsRead: 2500,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
      },
    ];
    const stats = computeBookStats({
      book,
      sessions,
      highlights: [
        {
          id: 'h1',
          bookId: 'b1',
          chapter: 0,
          quote: 'Quote',
          prefix: '',
          suffix: '',
          blockIndex: 0,
          offset: 0,
          color: 'lime',
          hasHighlight: true,
          note: 'Note text',
          createdAt: 1,
          updatedAt: 1,
          deletedAt: null,
        },
      ],
      words: [
        {
          id: 'w1',
          term: 'Calm',
          kind: 'Word',
          meaning: 'Peaceful',
          bookId: 'b1',
          status: 'mastered',
          added: 1,
          box: 5,
          due: 1,
          createdAt: 1,
          updatedAt: 1,
          deletedAt: null,
        },
      ],
    });

    expect(stats.userWpm).toBe(250);
    expect(stats.estimatedMinutesLeft).toBe(20);
    expect(stats.highlightsCount).toBe(1);
    expect(stats.notesCount).toBe(1);
    expect(stats.wordsMasteredCount).toBe(1);
    expect(formatDurationCompact(stats.totalSeconds)).toBe('10m');
    expect(formatLibraryStatsLine({book, sessions, words: []})).toBe('10m · 50% · 0 words');
    expect(DEFAULT_WPM).toBe(230);
  });

  it('marks word mastered after passing box 5', () => {
    expect(nextWordStatus(4, true, 'learning')).toBe('learning');
    expect(nextWordStatus(5, true, 'learning')).toBe('mastered');
    expect(nextWordStatus(5, false, 'mastered')).toBe('learning');
  });

  it('sanitizes pasted HTML and exports clean Markdown', () => {
    const clean = sanitizeNotebookPasteHtml(
      '<div><h2>Heading</h2><script>alert(1)</script><p onclick="evil()"><strong>Bold</strong> <a href="javascript:alert(1)">Bad</a> <a href="https://example.com">Good</a></p></div>',
    );
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<h2>Heading</h2>');
    expect(clean).toContain('<strong>Bold</strong>');
    expect(clean).toContain('href="https://example.com"');

    const md = tiptapJsonToMarkdown('Sample Book', {
      type: 'doc',
      content: [
        {type: 'heading', attrs: {level: 2}, content: [{type: 'text', text: 'Key Idea'}]},
        {
          type: 'blockquote',
          content: [{type: 'paragraph', content: [{type: 'text', text: 'Read deeply.'}]}],
        },
      ],
    });
    expect(md).toContain('# Sample Book');
    expect(md).toContain('## Key Idea');
    expect(md).toContain('> Read deeply.');
  });
});
