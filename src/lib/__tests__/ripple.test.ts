import {describe, expect, it} from 'vitest';
import type {
  HighlightRecord,
  NotebookRecord,
  RippleRecord,
  ThreadLinkRecord,
  ThreadRecord,
} from '../../db/schema';
import {buildEchoCandidates, ECHO_SCORE_THRESHOLD, findEchoSuggestion} from '../../features/reader/echoMatcher';
import {
  applyHighlightsToDom,
  extractContextAroundRange,
  extractSelectionAnchor,
  resolveHighlightRange,
} from '../annotations';
import {
  buildNotebookJson,
  buildNotebookMarkdown,
  buildNotebookText,
  getRippleNotesFilename,
} from '../rippleExport';
import {
  countLinksByThread,
  countRipplesByThread,
  migrateHighlightsToThreadsAndRipples,
} from '../rippleMigration';

describe('Ripple Notes anchors and DOM metadata', () => {
  it('captures ~200-char context and re-attaches after whitespace, punctuation, and minor text edits', () => {
    const container = document.createElement('div');
    const longLead =
      'Before this moment, many sailors debated the currents and watched the horizon through heavy mist as twilight settled across the quiet harbor. ';
    const longTail =
      ' Afterward they recorded every bearing in the ship ledger and prepared fresh lanterns for the long night watch.';
    container.innerHTML = `<p>${longLead}Small habits compound across calm mornings.${longTail}</p>`;

    const p = container.querySelector('p')!;
    const textNode = p.firstChild as Text;
    const target = 'Small habits compound across calm mornings.';
    const idx = (textNode.textContent || '').indexOf(target);
    const range = document.createRange();
    range.setStart(textNode, idx);
    range.setEnd(textNode, idx + target.length);

    const anchor = extractSelectionAnchor(container, range, 0)!;
    const context = extractContextAroundRange(container, range, 200);
    expect(context.contextBefore.length).toBeGreaterThan(80);
    expect(context.contextBefore.length).toBeLessThanOrEqual(200);
    expect(context.contextAfter.length).toBeGreaterThan(80);
    expect(context.contextAfter.length).toBeLessThanOrEqual(200);

    // 1. Whitespace + inline tag + curly quote variation
    container.innerHTML = `<p>New preface block</p><p>${longLead}  “Small   habits” compound  across\ncalm mornings.${longTail}</p>`;
    const fuzzyResolved = resolveHighlightRange(container, {
      ...anchor,
      blockIndex: 99,
      offset: 0,
    });
    expect(fuzzyResolved).not.toBeNull();
    expect(fuzzyResolved!.toString()).toContain('Small');
    expect(fuzzyResolved!.toString()).toContain('mornings');

    // 2. Minor word edit (ordered token-window fallback)
    container.innerHTML = `<p>${longLead}Small daily habits compound across very calm mornings.${longTail}</p>`;
    const tokenResolved = resolveHighlightRange(container, {
      ...anchor,
      blockIndex: 0,
      offset: 0,
    });
    expect(tokenResolved).not.toBeNull();
    expect(tokenResolved!.toString()).toContain('Small daily habits compound across very calm mornings');
  });

  it('stamps threadId, hasLaterRipple, and deepThread attributes on <mark>', () => {
    const container = document.createElement('div');
    container.innerHTML = '<p>Every careful reader keeps track of returning motifs.</p>';

    const hl: HighlightRecord = {
      id: 'thread-1',
      bookId: 'book-1',
      chapter: 0,
      quote: 'track of returning motifs',
      prefix: 'keeps ',
      suffix: '.',
      blockIndex: 0,
      offset: 26,
      color: 'lime',
      hasHighlight: true,
      note: 'First thought',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };

    const meta = new Map([['thread-1', {rippleCount: 3, hasLaterRipple: true}]]);
    applyHighlightsToDom(container, [hl], () => {}, meta);

    const mark = container.querySelector('mark[data-thread-id="thread-1"]');
    expect(mark).not.toBeNull();
    expect(mark?.getAttribute('data-has-later-ripple')).toBe('true');
    expect(mark?.getAttribute('data-deep-thread')).toBe('true');
    expect(mark?.getAttribute('data-has-note')).toBe('true');
  });
});

describe('Ripple Notes migration and chapter provenance', () => {
  it('migrates legacy highlights, notes, and notebooks into threads and ripples idempotently', () => {
    const legacyNotebook: NotebookRecord = {
      id: 'nb-legacy',
      bookId: 'book-1',
      title: '',
      freeformJSON: undefined as unknown as Record<string, unknown>,
      contentJSON: {type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: 'Legacy notes'}]}]},
      plainText: 'Legacy notes',
      createdAt: 100,
      updatedAt: 200,
      deletedAt: null,
    };

    const legacyHighlights: HighlightRecord[] = [
      {
        id: 'hl-with-note',
        bookId: 'book-1',
        chapter: 1,
        quote: 'Time reveals the shape of discipline.',
        prefix: '',
        suffix: '',
        blockIndex: 2,
        offset: 5,
        color: 'yellow',
        hasHighlight: true,
        note: 'Compare with chapter 5',
        createdAt: 1000,
        updatedAt: 1200,
        deletedAt: null,
      },
      {
        id: 'hl-no-note',
        bookId: 'book-1',
        chapter: 2,
        quote: 'Still waters run deep.',
        prefix: '',
        suffix: '',
        blockIndex: 0,
        offset: 0,
        color: 'lime',
        hasHighlight: true,
        createdAt: 1500,
        updatedAt: 1500,
        deletedAt: null,
      },
    ];

    const first = migrateHighlightsToThreadsAndRipples({
      files: [
        {
          id: 'book-1',
          file: new File(['x'], 'b.epub'),
          kind: 'Books',
          title: 'Book One',
          added: 50,
          saved: true,
        },
      ],
      notebooks: [legacyNotebook],
      highlights: legacyHighlights,
      threads: [],
      ripples: [],
    });

    expect(first.addedThreads).toBe(2);
    expect(first.addedRipples).toBe(1);
    expect(first.notebooks[0].title).toBe('Book One');
    expect(first.notebooks[0].freeformJSON).toEqual(legacyNotebook.contentJSON);
    expect(first.threads.map((t) => t.id)).toEqual(['hl-with-note', 'hl-no-note']);
    expect(first.ripples[0].threadId).toBe('hl-with-note');
    expect(first.ripples[0].writtenAtChapter).toBe(1);
    expect(first.ripples[0].writtenAtChapterLabel).toBe('Section 2');

    // Second run is idempotent
    const second = migrateHighlightsToThreadsAndRipples({
      notebooks: first.notebooks,
      highlights: legacyHighlights,
      threads: first.threads,
      ripples: first.ripples,
    });
    expect(second.addedThreads).toBe(0);
    expect(second.addedRipples).toBe(0);
    expect(second.threads).toHaveLength(2);
    expect(second.ripples).toHaveLength(1);
  });

  it('tracks ripple and link counts while excluding soft-deleted records', () => {
    const ripples: RippleRecord[] = [
      {
        id: 'r1',
        threadId: 't1',
        text: 'Chapter 3 reflection',
        writtenAtChapter: 2,
        writtenAtChapterLabel: 'Chapter 3',
        writtenAtProgress: 0.35,
        createdAt: 20,
        updatedAt: 20,
        deletedAt: null,
      },
      {
        id: 'r2',
        threadId: 't1',
        text: 'Deleted ripple',
        writtenAtChapter: 4,
        writtenAtChapterLabel: 'Chapter 5',
        writtenAtProgress: 0.7,
        createdAt: 30,
        updatedAt: 30,
        deletedAt: 40,
      },
    ];
    const links: ThreadLinkRecord[] = [
      {
        id: 'l1',
        fromThreadId: 't1',
        toThreadId: 't2',
        label: 'builds on',
        createdAt: 10,
        updatedAt: 10,
        deletedAt: null,
      },
    ];

    const groupedRipples = countRipplesByThread(ripples);
    expect(groupedRipples.get('t1')).toHaveLength(1);
    expect(groupedRipples.get('t1')?.[0].writtenAtChapter).toBe(2);
    expect(groupedRipples.get('t1')?.[0].writtenAtProgress).toBe(0.35);

    const groupedLinks = countLinksByThread(links);
    expect(groupedLinks.get('t1')).toHaveLength(1);
    expect(groupedLinks.get('t2')).toHaveLength(1);
  });
});

describe('Echo matcher across earlier chapters', () => {
  it('excludes current/future chapters and surfaces strong TF-IDF matches above threshold', () => {
    const threads: ThreadRecord[] = [
      {
        id: 't-ch1',
        notebookId: 'nb1',
        bookId: 'b1',
        anchor: {
          chapter: 0,
          chapterLabel: 'Chapter 1',
          quote: 'Discipline compounds quietly across winter mornings.',
          prefix: '',
          suffix: '',
          blockIndex: 0,
          offset: 0,
        },
        contextBefore: '',
        contextAfter: '',
        color: 'lime',
        hasHighlight: true,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
      },
      {
        id: 't-current',
        notebookId: 'nb1',
        bookId: 'b1',
        anchor: {
          chapter: 2,
          chapterLabel: 'Chapter 3',
          quote: 'Discipline compounds quietly across winter mornings.',
          prefix: '',
          suffix: '',
          blockIndex: 0,
          offset: 0,
        },
        contextBefore: '',
        contextAfter: '',
        color: 'lime',
        hasHighlight: true,
        createdAt: 2,
        updatedAt: 2,
        deletedAt: null,
      },
    ];

    const candidates = buildEchoCandidates(threads, [], 2);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].id).toBe('t-ch1');

    const match = findEchoSuggestion(
      [
        'Unrelated sentence about baking bread and warm kitchens.',
        'Looking closely at how discipline compounds across winter mornings changes every routine.',
      ],
      candidates,
      ECHO_SCORE_THRESHOLD,
    );

    expect(match).not.toBeNull();
    expect(match!.threadId).toBe('t-ch1');
    expect(match!.paragraphIndex).toBe(1);
    expect(match!.score).toBeGreaterThanOrEqual(ECHO_SCORE_THRESHOLD);
    expect(match!.matchedTerms.length).toBeGreaterThanOrEqual(2);

    const unrelated = findEchoSuggestion(
      ['Completely orthogonal maritime navigation celestial coordinates harbor wind sails.'],
      candidates,
      ECHO_SCORE_THRESHOLD,
    );
    expect(unrelated).toBeNull();
  });
});

describe('Ripple Notebook export formats', () => {
  const threads: ThreadRecord[] = [
    {
      id: 't1',
      notebookId: 'nb1',
      bookId: 'b1',
      anchor: {
        chapter: 0,
        chapterLabel: 'Chapter 1',
        quote: 'Small levers move heavy doors.',
        prefix: '',
        suffix: '',
        blockIndex: 0,
        offset: 0,
      },
      contextBefore: 'At the start of the trek, they noticed that',
      contextAfter: 'when placed along the grain.',
      color: 'lime',
      hasHighlight: true,
      createdAt: 1000,
      updatedAt: 1000,
      deletedAt: null,
    },
    {
      id: 't2',
      notebookId: 'nb1',
      bookId: 'b1',
      anchor: {
        chapter: 2,
        chapterLabel: 'Chapter 3',
        quote: 'Patience multiplies leverage.',
        prefix: '',
        suffix: '',
        blockIndex: 1,
        offset: 0,
      },
      contextBefore: '',
      contextAfter: '',
      color: 'yellow',
      hasHighlight: true,
      createdAt: 2000,
      updatedAt: 2000,
      deletedAt: null,
    },
  ];

  const ripples: RippleRecord[] = [
    {
      id: 'r1',
      threadId: 't1',
      text: 'This foreshadows chapter 3 completely.',
      writtenAtChapter: 2,
      writtenAtChapterLabel: 'Chapter 3',
      writtenAtProgress: 0.6,
      createdAt: 3000,
      updatedAt: 3000,
      deletedAt: null,
    },
  ];

  const links: ThreadLinkRecord[] = [
    {
      id: 'l1',
      fromThreadId: 't2',
      toThreadId: 't1',
      label: 'builds on',
      createdAt: 4000,
      updatedAt: 4000,
      deletedAt: null,
    },
  ];

  const notebook: NotebookRecord = {
    id: 'nb1',
    bookId: 'b1',
    title: 'The Quiet Craft',
    freeformJSON: {type: 'doc', content: []},
    plainText: 'Overall synthesis of the book.',
    createdAt: 500,
    updatedAt: 4500,
    deletedAt: null,
  };

  it('builds Markdown, plain text, and JSON in statement or timeline order without em dashes', () => {
    expect(getRippleNotesFilename('The: Quiet/Craft?', 'md')).toBe('The Quiet Craft - Ripple Notes.md');

    const mdStatement = buildNotebookMarkdown({
      bookTitle: 'The Quiet Craft',
      author: 'A. Writer',
      notebook,
      threads,
      ripples,
      links,
      order: 'statement',
      includeContext: true,
    });
    expect(mdStatement).toContain('# The Quiet Craft - Ripple Notes');
    expect(mdStatement).toContain('## Statements & Ripples');
    expect(mdStatement).toContain('Context: ...At the start of the trek');
    expect(mdStatement).toContain('**From Chapter 3**');
    expect(mdStatement).toContain('This foreshadows chapter 3 completely.');
    expect(mdStatement).toContain('## Connected Ideas');
    expect(mdStatement).toContain('[builds on]');
    expect(mdStatement).toContain('## My thoughts');
    expect(mdStatement).toContain('Overall synthesis of the book.');
    expect(mdStatement).not.toContain('\u2014');

    const mdTimeline = buildNotebookMarkdown({
      bookTitle: 'The Quiet Craft',
      notebook,
      threads,
      ripples,
      links,
      order: 'timeline',
      includeContext: false,
    });
    expect(mdTimeline).toContain('## Timeline of ripples');
    expect(mdTimeline).toContain('### Chapter 3');
    expect(mdTimeline).not.toContain('Context:');
    expect(mdTimeline).not.toContain('\u2014');

    const txt = buildNotebookText({
      bookTitle: 'The Quiet Craft',
      notebook,
      threads,
      ripples,
      links,
      order: 'statement',
      includeContext: true,
    });
    expect(txt).toContain('STATEMENTS & RIPPLES');
    expect(txt).toContain('CONNECTED IDEAS');
    expect(txt).not.toContain('\u2014');

    const json = JSON.parse(
      buildNotebookJson({
        bookTitle: 'The Quiet Craft',
        notebook,
        threads,
        ripples,
        links,
      }),
    );
    expect(json.threads).toHaveLength(2);
    expect(json.ripples).toHaveLength(1);
    expect(json.links).toHaveLength(1);
  });
});
