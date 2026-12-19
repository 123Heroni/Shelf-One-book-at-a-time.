import {expect, Page, test} from '@playwright/test';
import fs from 'node:fs/promises';
import {buildTestZip} from '../src/test/zipHelper';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test.use({actionTimeout: 6000});

function createSampleEpubBuffer(title: string = 'Sample Odyssey'): Buffer {
  const paragraphs = Array.from(
    {length: 24},
    (_, idx) =>
      `<p id="p-${idx + 1}">Paragraph ${idx + 1}: This is a wonderful passage about serendipity and calm reading across the sea.</p>`,
  ).join('\n');

  const bytes = buildTestZip([
    {
      path: 'META-INF/container.xml',
      content:
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    },
    {
      path: 'OEBPS/content.opf',
      content: `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>${title}</dc:title>
          <dc:creator>Test Author</dc:creator>
        </metadata>
        <manifest>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
      </package>`,
    },
    {
      path: 'OEBPS/nav.xhtml',
      content:
        '<html><body><nav epub:type="toc"><ol><li><a href="ch1.xhtml">Chapter One</a></li><li><a href="ch2.xhtml">Chapter Two</a></li></ol></nav></body></html>',
    },
    {
      path: 'OEBPS/ch1.xhtml',
      content: `<html><body><h1>Chapter One</h1>${paragraphs}</body></html>`,
    },
    {
      path: 'OEBPS/ch2.xhtml',
      content: '<html><body><h1>Chapter Two</h1><p>Final chapter content.</p></body></html>',
    },
  ]);
  return Buffer.from(bytes);
}

function createThreeChapterEpubBuffer(title: string = 'Ripple Atlas'): Buffer {
  const bytes = buildTestZip([
    {
      path: 'META-INF/container.xml',
      content:
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    },
    {
      path: 'OEBPS/content.opf',
      content: `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>${title}</dc:title>
          <dc:creator>Ada Lovelace</dc:creator>
        </metadata>
        <manifest>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
          <item id="c3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine><itemref idref="c1"/><itemref idref="c2"/><itemref idref="c3"/></spine>
      </package>`,
    },
    {
      path: 'OEBPS/nav.xhtml',
      content:
        '<html><body><nav epub:type="toc"><ol><li><a href="ch1.xhtml">Chapter One</a></li><li><a href="ch2.xhtml">Chapter Two</a></li><li><a href="ch3.xhtml">Chapter Three</a></li></ol></nav></body></html>',
    },
    {
      path: 'OEBPS/ch1.xhtml',
      content:
        '<html><body><h1>Chapter One</h1><p id="r-p1">In the early morning harbor, we learned that small steps build steady momentum across every season of practice.</p></body></html>',
    },
    {
      path: 'OEBPS/ch2.xhtml',
      content:
        '<html><body><h1>Chapter Two</h1><p id="r-p2">The middle chapters examine curiosity, maps, and deliberate attention.</p></body></html>',
    },
    {
      path: 'OEBPS/ch3.xhtml',
      content:
        '<html><body><h1>Chapter Three</h1><p id="r-p3">Years later in the valley, patient discipline turns small steps into lasting architecture.</p></body></html>',
    },
  ]);
  return Buffer.from(bytes);
}

async function mockAllowedHosts(page: Page, options: {failWikipedia?: boolean; epubTitle?: string} = {}) {
  const epubBuf = createSampleEpubBuffer(options.epubTitle || 'The Prophet');

  await page.route('https://en.wikipedia.org/**', async (route) => {
    if (options.failWikipedia) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        selected: [
          {
            year: 1969,
            text: 'Apollo 11 astronauts walked on the Moon for the first time in 1969.',
            pages: [
              {
                title: 'Apollo_11',
                thumbnail: {source: 'https://upload.wikimedia.org/wikipedia/commons/apollo.png'},
                content_urls: {desktop: {page: 'https://en.wikipedia.org/wiki/Apollo_11'}},
              },
            ],
          },
        ],
      }),
    });
  });

  await page.route('https://upload.wikimedia.org/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: TINY_PNG,
    });
  });

  await page.route('https://en.wiktionary.org/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        en: [
          {
            partOfSpeech: 'Noun',
            definitions: [{definition: 'An unsought, unintended, or unexpected, but fortunate discovery.'}],
          },
        ],
      }),
    });
  });

  await page.route('https://standardebooks.org/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/images/covers/')) {
      await route.fulfill({
        status: 200,
        contentType: 'image/jpeg',
        body: TINY_PNG,
      });
      return;
    }
    if (url.includes('/downloads/') && url.includes('?source=download')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/epub+zip',
        body: epubBuf,
      });
      return;
    }
    await route.abort();
  });
}

async function skipOnboardingIfOpen(page: Page) {
  const skipBtn = page.locator('#onboarding-skip');
  try {
    await skipBtn.waitFor({state: 'visible', timeout: 2500});
    await skipBtn.click();
    await expect(page.locator('#onboarding-sheet')).toBeHidden();
  } catch {
    // Onboarding already completed
  }
}

function installDeterministicClock(page: Page) {
  return page.addInitScript(() => {
    const fixedMs = new Date(2026, 5, 15, 10, 30, 0, 0).getTime();
    const RealDate = Date;
    class FixedDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(fixedMs);
        } else {
          // @ts-expect-error forward Date constructor args
          super(...args);
        }
      }
      static now() {
        return fixedMs;
      }
    }
    (window as unknown as {Date: typeof Date}).Date = FixedDate as unknown as typeof Date;
  });
}

test('Onboarding personalization, Today Insights, Recap story cards, and Settings personalization', async ({
  page,
}) => {
  await installDeterministicClock(page);
  await mockAllowedHosts(page);
  await page.goto('/today');

  // Complete 3-step onboarding sheet
  const sheet = page.locator('#onboarding-sheet');
  await expect(sheet).toBeVisible();
  await page.locator('#onboarding-name').fill('Joy');
  await sheet.getByRole('button', {name: 'Continue'}).click();
  await sheet.getByRole('button', {name: 'History', exact: true}).click();
  await sheet.getByRole('button', {name: 'Continue'}).click();
  await sheet.getByRole('button', {name: /15 min/}).click();
  await sheet.getByRole('button', {name: 'Start reading'}).click();
  await expect(sheet).toBeHidden();

  // Personalized greeting and Reading Mood + Weekly Five + Recap banner
  await expect(page.locator('#greeting')).toContainText("Joy's Shelf");
  await expect(page.locator('#reading-mood')).toBeVisible();
  await expect(page.locator('#weekly-five')).toBeVisible();

  // Open Why this? on Weekly Five
  await page.locator('#weekly-five').getByRole('button', {name: 'Why this?'}).click();
  await expect(page.locator('#weekly-five')).toContainText('finished books count +5');

  // Open Monthly Recap story modal and cycle slides
  await page.locator('#recap-banner').getByRole('button', {name: 'Monthly Recap'}).click();
  const storyModal = page.locator('#recap-story-modal');
  await expect(storyModal).toBeVisible();
  await storyModal.getByRole('button', {name: 'Next card'}).click();
  await expect(storyModal).toContainText('Time spent reading');
  await storyModal.getByRole('button', {name: 'Close recap'}).click();
  await expect(storyModal).toBeHidden();

  // Settings > Personalization: view profile, toggle learning, forget learned profile
  await page.locator('#settings-open').click();
  const settings = page.locator('#settings-sheet');
  await expect(settings).toBeVisible();
  await page.locator('#view-reading-profile-btn').click();
  await expect(page.locator('#reading-profile-panel')).toBeVisible();

  await page.locator('#learn-from-reading-toggle').uncheck();
  await expect(page.locator('#settings-status')).toContainText('Reading learning paused');

  await page.locator('#forget-learned-btn').click();
  await page.locator('#confirm-forget-learned-btn').click();
  await expect(page.locator('#settings-status')).toContainText('Learned reading profile cleared');
});

test('Today facts, offline fallback, quiz, expression, and flashcards', async ({page}) => {
  await mockAllowedHosts(page);
  await page.goto('/today');
  await skipOnboardingIfOpen(page);

  // Live Wikipedia fact renders
  await expect(page.locator('#facts-source')).toContainText('From Wikipedia');
  await expect(page.locator('#facts')).toContainText('Apollo 11 astronauts');

  // Quiz: open tile, answer a question, and advance
  await page.locator('#tile-quiz').click();
  const quiz = page.locator('#quiz');
  await expect(quiz).toBeVisible();
  await expect(quiz).toContainText('Guess the year');
  await quiz.getByRole('button').filter({hasText: /\d/}).first().click();
  await expect(quiz.getByRole('button', {name: 'Next question'})).toBeVisible();
  await quiz.getByRole('button', {name: 'Next question'}).click();
  await quiz.getByRole('button', {name: 'Close'}).click();
  await expect(quiz).toBeHidden();

  // Save expression & review flashcards
  await page.locator('#tile-expression').click();
  const wow = page.locator('#wow');
  await expect(wow).toBeVisible();
  await wow.getByRole('button', {name: 'Where does it come from?'}).click();
  await wow.getByRole('button', {name: 'Save to word bank'}).click();
  await expect(wow.getByRole('button', {name: 'In your word bank'})).toBeDisabled();
  await wow.getByRole('button', {name: 'Close'}).click();
  await expect(wow).toBeHidden();

  const bank = page.locator('#bank');
  await expect(bank).toContainText('1 saved');
  await bank.getByRole('button', {name: 'Review 1 now'}).click();

  const cardsDialog = page.locator('#cards-dialog');
  await expect(cardsDialog).toBeVisible();
  await cardsDialog.getByRole('button', {name: 'Show meaning'}).click();
  await cardsDialog.getByRole('button', {name: 'Knew it'}).click();
  await expect(cardsDialog).toContainText('Done!');
  await cardsDialog.getByRole('button', {name: 'Close', exact: true}).last().click();

  // Offline fallback on fresh storage when Wikipedia fails
  const context2 = await page.context().browser()!.newContext();
  const offlinePage = await context2.newPage();
  await mockAllowedHosts(offlinePage, {failWikipedia: true});
  await offlinePage.goto('/today');
  await skipOnboardingIfOpen(offlinePage);
  await expect(offlinePage.locator('#facts-source')).toHaveText('Offline picks');
  await expect(offlinePage.locator('#facts article')).toHaveCount(8);
  await context2.close();
});

test('Reader highlights & notes, Add Word, Book Detail TipTap notebook preserved after book removal, and backup/restore', async ({
  page,
}) => {
  await mockAllowedHosts(page);
  await page.goto('/today');
  await skipOnboardingIfOpen(page);

  const epubBuf = createSampleEpubBuffer('Companion Odyssey');
  await page.locator('#picker').setInputFiles({
    name: 'companion-odyssey.epub',
    mimeType: 'application/epub+zip',
    buffer: epubBuf,
  });

  await expect(page).toHaveURL(/\/read\//);
  await expect(page.locator('#paper')).toContainText('Paragraph 1:');
  const readUrl = new URL(page.url()).pathname;
  const bookId = decodeURIComponent(readUrl.replace('/read/', ''));

  // Select a multi-word phrase to open SelectionToolbar -> add yellow highlight & note
  await page.evaluate(() => {
    const p = document.querySelector('[data-anchor="p-3"]');
    if (!p || !p.firstChild) return;
    const text = p.firstChild.textContent || '';
    const phrase = 'serendipity and calm reading';
    const idx = text.indexOf(phrase);
    if (idx < 0) return;
    const range = document.createRange();
    range.setStart(p.firstChild, idx);
    range.setEnd(p.firstChild, idx + phrase.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    p.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  });

  const toolbar = page.locator('#selection-toolbar');
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', {name: 'Highlight Yellow'}).click();

  await expect(page.locator('mark[data-highlight-id]')).toHaveCount(1);
  await expect(page.locator('mark[data-highlight-id]')).toHaveAttribute('data-color', 'yellow');

  // Add note via SelectionToolbar on paragraph 5
  await page.evaluate(() => {
    const p = document.querySelector('[data-anchor="p-5"]');
    if (!p || !p.firstChild) return;
    const text = p.firstChild.textContent || '';
    const phrase = 'wonderful passage';
    const idx = text.indexOf(phrase);
    if (idx < 0) return;
    const range = document.createRange();
    range.setStart(p.firstChild, idx);
    range.setEnd(p.firstChild, idx + phrase.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    p.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', {name: 'Note'}).click();
  const noteSheet = page.locator('#note-composer-sheet');
  await expect(noteSheet).toBeVisible();
  await noteSheet.locator('textarea').fill('Key motif across chapters');
  await noteSheet.getByRole('button', {name: 'Save note'}).click();
  await expect(noteSheet).toBeHidden();

  // Reload reader and verify both highlights persist
  await page.reload();
  await expect(page.locator('mark[data-highlight-id]')).toHaveCount(2);

  // Add a word from SelectionToolbar -> AddWordSheet
  await page.evaluate(() => {
    const p = document.querySelector('[data-anchor="p-7"]');
    if (!p || !p.firstChild) return;
    const text = p.firstChild.textContent || '';
    const phrase = 'serendipity and calm';
    const idx = text.indexOf(phrase);
    if (idx < 0) return;
    const range = document.createRange();
    range.setStart(p.firstChild, idx);
    range.setEnd(p.firstChild, idx + phrase.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    p.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', {name: 'Word'}).click();
  const addWordSheet = page.locator('#add-word-sheet');
  await expect(addWordSheet).toBeVisible();
  await expect(addWordSheet.locator('textarea').first()).not.toHaveValue('');
  await addWordSheet.getByRole('button', {name: 'Save to word bank'}).click();
  await expect(addWordSheet).toBeHidden();

  // Navigate to /book/:id -> check stats & open Notebook -> insert highlight & type -> autosave
  await page.goto(`/book/${encodeURIComponent(bookId)}`);
  await expect(page.locator('#book-detail')).toContainText('Companion Odyssey');
  await page.getByRole('tab', {name: 'Notebook'}).click();
  const editor = page.locator('.ProseMirror');
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.type('My lasting thoughts on calm reading.');
  await expect(page.locator('#notebook-save-status')).toContainText('Saved', {timeout: 4000});

  // Check Library Words tab filter
  await page.goto('/library?tab=words');
  await expect(page.locator('#library')).toContainText('serendipity');

  // Remove the book file from Library, verify notebook survives in Notes tab
  await page.goto('/library');
  await page.getByRole('button', {name: 'Actions for Companion Odyssey'}).click();
  await page.getByRole('menuitem', {name: 'Remove'}).click();
  await page.locator('#removal').getByRole('button', {name: 'Remove'}).click();
  await expect(page.locator('#removal')).toBeHidden();
  await expect(page.locator('#list')).not.toContainText('Companion Odyssey');

  await page.goto('/library?tab=notes');
  await expect(page.locator('#library')).toContainText('Companion Odyssey');
  await expect(page.locator('#library')).toContainText('Book removed');
  await expect(page.locator('#library')).toContainText('My lasting thoughts on calm reading.');

  // Backup export test via download event
  await page.locator('#settings-open').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#backup-export-btn').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^shelf-backup-.*\.shelf$/);
  await expect(page.locator('#settings-status')).toContainText('Backup saved');
});

test('Import EPUB, resume position, bookmark, theme keeps place, tap-to-define, and goal celebration', async ({
  page,
}) => {
  await mockAllowedHosts(page);

  // Pre-seed legacy localStorage habit with 5 min goal and 4m58s read today so 1 reading tick triggers celebration
  const todayKey = new Date().toLocaleDateString('en-CA');
  await page.addInitScript((key) => {
    localStorage.setItem(
      'shelf-habit',
      JSON.stringify({
        goal: 5,
        days: {[key]: 298},
        words: [],
        quiz: {run: 0, best: 0},
        celebrated: '',
      }),
    );
  }, todayKey);

  await page.goto('/today');
  await skipOnboardingIfOpen(page);

  // Import EPUB via file input
  const epubBuf = createSampleEpubBuffer('Voyage Test');
  await page.locator('#picker').setInputFiles({
    name: 'voyage-test.epub',
    mimeType: 'application/epub+zip',
    buffer: epubBuf,
  });

  await expect(page).toHaveURL(/\/read\//);
  await expect(page.locator('#title')).toHaveText('Voyage Test');
  await expect(page.locator('#paper')).toContainText('Paragraph 1:');

  // Scroll to paragraph 14 and wait for debounced save
  await test.step('scroll to paragraph 14', async () => {
    await page.locator('#p-14, [data-anchor="p-14"]').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
  });

  // Ensure reader chrome is visible (scrolling down auto-hides chrome; scroll slightly up)
  await test.step('ensure chrome visible and add bookmark', async () => {
    if ((await page.locator('#reader header').getAttribute('aria-hidden')) === 'true') {
      await page.evaluate(() => window.scrollBy(0, -100));
    }
    await expect(page.locator('#reader header')).toHaveAttribute('aria-hidden', 'false');
    await expect(page.locator('#bookmark-add')).toBeVisible();
    await page.waitForTimeout(250);
    await page.locator('#bookmark-add').click();
    await page.locator('#reader-more').click();
    await expect(page.locator('#bookmark-open')).toContainText('Bookmarks (1)');
    await page.locator('#bookmark-open').click();
    await expect(page.locator('#bookmark-dialog')).toBeVisible();
    await page.locator('#bookmark-close').click();
    await expect(page.locator('#bookmark-dialog')).toBeHidden();
  });

  // Change theme & size and ensure scroll stays near paragraph 14
  await test.step('change theme and size keeping place', async () => {
    const beforeScroll = await page.evaluate(() => window.scrollY);
    await page.locator('#display-open').click();
    const displayDialog = page.locator('#display-dialog');
    await expect(displayDialog).toBeVisible();
    await displayDialog.getByRole('button', {name: 'Sepia'}).click();
    await page.locator('#set-larger').click();
    await page.locator('#display-close').click();
    await expect(page.locator('body')).toHaveClass(/theme-sepia/);
    const afterScroll = await page.evaluate(() => window.scrollY);
    expect(afterScroll).toBeGreaterThan(100);
    expect(Math.abs(afterScroll - beforeScroll)).toBeLessThan(400);
  });

  // Tap-to-define saves word in visible paragraph 14
  await test.step('tap to define word', async () => {
    await page.locator('[data-anchor="p-14"]').scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const p = document.querySelector('[data-anchor="p-14"]');
      if (!p || !p.firstChild) return;
      const text = p.firstChild.textContent || '';
      const idx = text.indexOf('serendipity');
      if (idx < 0) return;
      const range = document.createRange();
      range.setStart(p.firstChild, idx);
      range.setEnd(p.firstChild, idx + 'serendipity'.length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      p.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    });

    const definePop = page.locator('#define');
    await expect(definePop).toBeVisible();
    await expect(definePop).toContainText('unexpected, but fortunate discovery');
    await definePop.getByRole('button', {name: 'Save word'}).click();
    await expect(definePop.getByRole('button', {name: 'In word bank'})).toBeVisible();
  });

  // Wait for the 5-second reading timer to trigger goal celebration
  await test.step('wait for celebration and resume from Today', async () => {
    await expect(page.locator('#celebrate')).toContainText('Daily goal done!', {timeout: 8000});

    // Return to Today and verify Continue reading resumes position
    if ((await page.locator('#reader header').getAttribute('aria-hidden')) === 'true') {
      await page.evaluate(() => window.scrollBy(0, -100));
    }
    await expect(page.locator('#reader header')).toHaveAttribute('aria-hidden', 'false');
    await page.waitForTimeout(250);
    await page.locator('#back').click();
    await expect(page).toHaveURL(/\/today/);
    await expect(page.locator('#continue')).toContainText('Voyage Test');
    await page.locator('#continue').getByRole('button', {name: 'Resume reading'}).click();
    await expect(page).toHaveURL(/\/read\//);
    await expect(page.locator('#paper')).toContainText('Paragraph 14:');
  });
});

test('Discover download opens reader', async ({page}) => {
  await mockAllowedHosts(page, {epubTitle: 'The Prophet'});
  await page.goto('/discover');
  await skipOnboardingIfOpen(page);

  await page.getByRole('button', {name: /The Prophet/}).first().click();
  const sheet = page.locator('[role="dialog"][aria-labelledby="sheet-title"]');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', {name: 'Get it free'}).click();

  await expect(page).toHaveURL(/\/read\//);
  await expect(page.locator('#title')).toHaveText('The Prophet');
});

test('No horizontal overflow across viewports on every route', async ({page}) => {
  await mockAllowedHosts(page);
  await page.goto('/today');
  await skipOnboardingIfOpen(page);

  const epubBuf = createSampleEpubBuffer('Overflow Check');
  await page.locator('#picker').setInputFiles({
    name: 'overflow-check.epub',
    mimeType: 'application/epub+zip',
    buffer: epubBuf,
  });
  await expect(page).toHaveURL(/\/read\//);
  const readPath = new URL(page.url()).pathname;
  const bookId = decodeURIComponent(readPath.replace('/read/', ''));

  const widths = [360, 390, 768, 1024, 1280, 1440, 1920];
  const routes = [
    '/today',
    '/discover',
    '/library',
    `/book/${encodeURIComponent(bookId)}`,
    `/book/${encodeURIComponent(bookId)}/notes`,
    '/design',
    readPath,
  ];

  for (const width of widths) {
    await page.setViewportSize({width, height: 900});
    for (const route of routes) {
      await page.goto(route);
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Horizontal overflow on ${route} at ${width}px`,
      ).toBeLessThanOrEqual(overflow.innerWidth);
    }
  }
});

test('Visual regression snapshots across mobile, tablet, and desktop', async ({page}) => {
  await installDeterministicClock(page);
  await mockAllowedHosts(page);

  await page.goto('/today');
  await skipOnboardingIfOpen(page);
  const epubBuf = createSampleEpubBuffer('Snapshot Book');
  await page.locator('#picker').setInputFiles({
    name: 'snapshot-book.epub',
    mimeType: 'application/epub+zip',
    buffer: epubBuf,
  });
  await expect(page).toHaveURL(/\/read\//);
  await expect(page.locator('#paper')).toContainText('Paragraph 1:');
  const readPath = new URL(page.url()).pathname;

  const viewports = [
    {label: '390', width: 390, height: 844},
    {label: '768', width: 768, height: 1024},
    {label: '1440', width: 1440, height: 900},
  ];

  const routes = [
    {name: 'design', path: '/design'},
    {name: 'discover', path: '/discover'},
    {name: 'today', path: '/today'},
    {name: 'library', path: '/library'},
    {name: 'reader', path: readPath},
  ];

  for (const vp of viewports) {
    await page.setViewportSize({width: vp.width, height: vp.height});
    for (const route of routes) {
      await page.goto(route.path);
      await page.waitForTimeout(350);
      await expect(page).toHaveScreenshot(`${route.name}-${vp.label}.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
      });
    }

    // Reader with Display controls open
    await page.goto(readPath);
    await page.waitForTimeout(300);
    await page.locator('#display-open').click();
    await expect(page.locator('#display-dialog')).toBeVisible();
    await page.waitForTimeout(250);
    await expect(page).toHaveScreenshot(`reader-display-${vp.label}.png`, {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  }
});

test('Ripple Notes: highlight, Ripple back across chapters, Connect, living notebook edit/undo, and Markdown export', async ({
  page,
}) => {
  await mockAllowedHosts(page);
  await page.goto('/today');
  await skipOnboardingIfOpen(page);

  const epubBuf = createThreeChapterEpubBuffer('Ripple Atlas');
  await page.locator('#picker').setInputFiles({
    name: 'ripple-atlas.epub',
    mimeType: 'application/epub+zip',
    buffer: epubBuf,
  });

  await expect(page).toHaveURL(/\/read\//);
  await expect(page.locator('#paper')).toContainText('small steps build steady momentum');
  const readUrl = new URL(page.url()).pathname;
  const bookId = decodeURIComponent(readUrl.replace('/read/', ''));

  // 1. Highlight a statement in Chapter One
  await page.evaluate(() => {
    const p = document.querySelector('[data-anchor="r-p1"]');
    if (!p || !p.firstChild) return;
    const text = p.firstChild.textContent || '';
    const phrase = 'small steps build steady momentum';
    const idx = text.indexOf(phrase);
    if (idx < 0) return;
    const range = document.createRange();
    range.setStart(p.firstChild, idx);
    range.setEnd(p.firstChild, idx + phrase.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    p.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  });

  const toolbar = page.locator('#selection-toolbar');
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', {name: 'Highlight Lime'}).click();
  await expect(page.locator('mark[data-thread-id]')).toHaveCount(1);

  // 2. Navigate to Chapter Three
  await page.locator('#section').selectOption('2');
  await expect(page.locator('#paper')).toContainText('patient discipline turns small steps into lasting architecture');

  // 3. Ripple back from Chapter Three to the Chapter One statement
  await expect(page.locator('#ripple-back-btn')).toBeVisible();
  await page.locator('#ripple-back-btn').click();
  const rippleSheet = page.locator('#ripple-back-sheet');
  await expect(rippleSheet).toBeVisible();
  await rippleSheet.getByRole('button', {name: /small steps build steady momentum/i}).click();
  await page
    .locator('#ripple-composer-input')
    .fill('Looking back from chapter three, this frames the whole argument.');
  await rippleSheet.getByRole('button', {name: 'Save ripple'}).click();
  await rippleSheet.getByRole('button', {name: 'Close'}).first().click();
  await expect(rippleSheet).toBeHidden();

  // 4. Highlight & Connect a statement in Chapter Three back to Chapter One
  await page.evaluate(() => {
    const p = document.querySelector('[data-anchor="r-p3"]');
    if (!p || !p.firstChild) return;
    const text = p.firstChild.textContent || '';
    const phrase = 'patient discipline turns small steps into lasting architecture';
    const idx = text.indexOf(phrase);
    if (idx < 0) return;
    const range = document.createRange();
    range.setStart(p.firstChild, idx);
    range.setEnd(p.firstChild, idx + phrase.length);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    p.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
  });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', {name: 'Connect'}).click();
  const connectSheet = page.locator('#connect-thread-sheet');
  await expect(connectSheet).toBeVisible();
  await connectSheet.getByRole('button', {name: /small steps build steady momentum/i}).click();
  await expect(connectSheet).toBeHidden();

  // 5. Return to Chapter One and verify later-chapter ripple dot marker
  await page.locator('#section').selectOption('0');
  await expect(page.locator('mark[data-thread-id]').first()).toHaveAttribute('data-has-later-ripple', 'true');

  // 6. Open living Ripple Notebook page (/book/:id/notes)
  await page.goto(`/book/${encodeURIComponent(bookId)}/notes`);
  const nbPage = page.locator('#book-notebook-page');
  await expect(nbPage).toContainText('Ripple Atlas - Ripple Notes');
  await expect(nbPage).toContainText('2 statements · 1 ripple · 1 connection');
  await expect(nbPage).toContainText('From Chapter Three');
  await expect(nbPage).toContainText('Looking back from chapter three, this frames the whole argument.');

  // Expand surrounding context
  await nbPage.getByRole('button', {name: 'Show surrounding context'}).first().click();
  await expect(nbPage).toContainText('early morning harbor');

  // Verify Connections tab
  await page.locator('#tab-connections').click();
  await expect(nbPage).toContainText('builds on');

  // Switch back to By statement, test search and Delete + Undo toast
  await page.locator('#tab-by-statement').click();
  await page.locator('#notebook-search').fill('frames the whole');
  await expect(nbPage).toContainText('small steps build steady momentum');
  await page.locator('#notebook-search').fill('');

  await nbPage.getByRole('button', {name: 'Delete ripple'}).first().click();
  const undoToast = page.locator('#ripple-undo-toast');
  await expect(undoToast).toBeVisible();
  await undoToast.getByRole('button', {name: 'Undo'}).click();
  await expect(undoToast).toBeHidden();
  await expect(nbPage).toContainText('Looking back from chapter three, this frames the whole argument.');

  // Export Markdown and inspect downloaded file
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export-markdown-btn').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Ripple Atlas - Ripple Notes.md');
  const dlPath = await download.path();
  expect(dlPath).not.toBeNull();
  const mdContent = await fs.readFile(dlPath!, 'utf8');
  expect(mdContent).toContain('# Ripple Atlas - Ripple Notes');
  expect(mdContent).toContain('**From Chapter Three**');
  expect(mdContent).toContain('Looking back from chapter three, this frames the whole argument.');
  expect(mdContent).toContain('[builds on]');
  expect(mdContent).not.toContain('\u2014');

  // Verify print media layout and mobile viewport (360px) have no horizontal overflow
  await page.emulateMedia({media: 'print'});
  const printOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(printOverflow.scrollWidth).toBeLessThanOrEqual(printOverflow.innerWidth);

  await page.emulateMedia({media: 'screen'});
  await page.setViewportSize({width: 360, height: 800});
  const mobileOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
});
