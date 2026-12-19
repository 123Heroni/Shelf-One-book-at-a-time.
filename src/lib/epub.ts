import {basicName, ext, IMAGE_TYPES} from './files';
import {parseXml, readZip, resolvePath, sortedPaths, xmlFirst, xmlNodes, ZipArchive} from './zip';

export interface ReadableBook {
  zip: ZipArchive;
  chapters: string[];
  names: Map<string, string>;
  cover?: Blob;
  comic?: boolean;
  weights: number[];
  title?: string;
  author?: string;
}

export type SafeNode =
  | {type: 'text'; value: string}
  | {
      type: 'element';
      tag: string;
      anchor?: string;
      alt?: string;
      src?: string;
      internalLink?: {chapter: number; hash: string};
      children: SafeNode[];
    };

export const ALLOWED_HTML_TAGS = new Set(
  'a p div span section article h1 h2 h3 h4 h5 h6 ul ol li dl dt dd blockquote pre code em i b strong u s sub sup br hr img figure figcaption table thead tbody tr th td'.split(
    ' ',
  ),
);

export const IGNORED_HTML_TAGS = new Set('head script style iframe object embed form template'.split(' '));

export async function loadBook(file: Blob): Promise<ReadableBook> {
  const zip = await readZip(file);
  const container = parseXml(await zip.text('META-INF/container.xml'));
  const opf = xmlFirst(container, 'rootfile')?.getAttribute('full-path');
  if (!opf) throw new Error('This EPUB is missing its package manifest.');
  const packageDocument = parseXml(await zip.text(opf));
  const manifest = new Map(
    xmlNodes(packageDocument, 'item').map((item) => [item.getAttribute('id') ?? '', item]),
  );
  const chapters = xmlNodes(packageDocument, 'itemref')
    .map((item) => {
      const idref = item.getAttribute('idref') ?? '';
      const href = manifest.get(idref)?.getAttribute('href');
      return href ? resolvePath(opf, href) : '';
    })
    .filter((path) => path.length > 0 && zip.entries.has(path));

  if (!chapters.length) throw new Error('This EPUB has no readable chapters.');

  const names = new Map<string, string>();
  const nav = Array.from(manifest.values()).find((item) =>
    (item.getAttribute('properties') || '').split(/\s+/).includes('nav'),
  );
  const spineToc = xmlFirst(packageDocument, 'spine')?.getAttribute('toc') ?? '';
  const ncx =
    manifest.get(spineToc) ||
    Array.from(manifest.values()).find((item) => item.getAttribute('media-type') === 'application/x-dtbncx+xml');

  try {
    if (nav) {
      const navHref = nav.getAttribute('href') ?? '';
      const path = resolvePath(opf, navHref);
      const tree = new DOMParser().parseFromString(await zip.text(path), 'text/html');
      const toc =
        Array.from(tree.querySelectorAll('nav')).find((node) => node.getAttribute('epub:type') === 'toc') ||
        tree.querySelector('nav');
      for (const link of Array.from(toc?.querySelectorAll('a[href]') || [])) {
        const href = link.getAttribute('href') ?? '';
        const target = resolvePath(path, href);
        if (target && !names.has(target)) {
          names.set(target, (link.textContent ?? '').trim());
        }
      }
    } else if (ncx) {
      const ncxHref = ncx.getAttribute('href') ?? '';
      const path = resolvePath(opf, ncxHref);
      const tree = parseXml(await zip.text(path));
      for (const point of xmlNodes(tree, 'navPoint')) {
        const src = xmlFirst(point, 'content')?.getAttribute('src') ?? '';
        const target = resolvePath(path, src);
        const label = (xmlFirst(point, 'text')?.textContent ?? '').trim();
        if (target && !names.has(target)) {
          names.set(target, label);
        }
      }
    }
  } catch {
    /* A broken contents list still leaves the spine readable. */
  }

  const coverId = xmlNodes(packageDocument, 'meta')
    .find((meta) => meta.getAttribute('name') === 'cover')
    ?.getAttribute('content');
  const coverItem =
    (coverId ? manifest.get(coverId) : undefined) ||
    Array.from(manifest.values()).find((item) =>
      (item.getAttribute('properties') || '').split(/\s+/).includes('cover-image'),
    );

  let cover: Blob | undefined;
  if (coverItem) {
    try {
      const href = coverItem.getAttribute('href') ?? '';
      const path = resolvePath(opf, href);
      const mime = IMAGE_TYPES[ext(path)];
      if (mime && zip.entries.has(path)) {
        const data = await zip.read(path);
        const copy = new Uint8Array(data.byteLength);
        copy.set(data);
        cover = new Blob([copy], {type: mime});
      }
    } catch {
      /* The cover is optional. */
    }
  }

  const weights = chapters.map((path) => Math.max(1, zip.entries.get(path)?.size || 1));
  return {
    zip,
    chapters,
    names,
    cover,
    weights,
    title: xmlFirst(packageDocument, 'title')?.textContent?.trim() || undefined,
    author: xmlFirst(packageDocument, 'creator')?.textContent?.trim() || undefined,
  };
}

export async function loadComic(file: File): Promise<ReadableBook> {
  const zip = await readZip(file);
  const pages = sortedPaths(zip, /\.(png|jpe?g|gif|webp|avif|bmp)$/i).filter(
    (path) => !path.startsWith('__MACOSX/') && !(path.split('/').pop() ?? '').startsWith('.'),
  );
  if (!pages.length) throw new Error('This comic archive has no readable pages.');
  const names = new Map(pages.map((path, index) => [path, `Page ${index + 1}`]));
  let cover: Blob | undefined;
  try {
    const data = await zip.read(pages[0]);
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    cover = new Blob([copy], {type: IMAGE_TYPES[ext(pages[0])]});
  } catch {
    /* The cover is optional. */
  }
  return {
    zip,
    chapters: pages,
    names,
    cover,
    comic: true,
    weights: pages.map(() => 1),
    title: basicName(file.name),
  };
}

export function loadReadable(file: File): Promise<ReadableBook> {
  return ext(file.name) === 'cbz' ? loadComic(file) : loadBook(file);
}

export async function renderChapterAst(
  book: ReadableBook,
  path: string,
  urls: string[],
): Promise<SafeNode[]> {
  const markup = await book.zip.text(path);
  return sanitizeChapterHtml(markup, book, path, urls);
}

export async function sanitizeChapterHtml(
  markup: string,
  book: Pick<ReadableBook, 'zip' | 'chapters'>,
  path: string,
  urls: string[],
): Promise<SafeNode[]> {
  const source = new DOMParser().parseFromString(markup, 'text/html');
  const pending: Promise<void>[] = [];

  function copy(input: ChildNode, targetList: SafeNode[]): void {
    if (input.nodeType === Node.TEXT_NODE) {
      targetList.push({type: 'text', value: input.textContent ?? ''});
      return;
    }
    if (input.nodeType !== Node.ELEMENT_NODE) return;
    const element = input as Element;
    const name = element.localName.toLowerCase();
    if (IGNORED_HTML_TAGS.has(name)) return;

    if (name === 'img' || name === 'image') {
      const imgNode: Extract<SafeNode, {type: 'element'}> = {
        type: 'element',
        tag: 'img',
        alt: element.getAttribute('alt') || '',
        children: [],
      };
      const src =
        element.getAttribute('src') || element.getAttribute('href') || element.getAttribute('xlink:href');
      if (src) {
        pending.push(
          (async () => {
            const imagePath = resolvePath(path, src);
            const mime = IMAGE_TYPES[ext(imagePath)];
            if (mime && book.zip.entries.has(imagePath)) {
              const data = await book.zip.read(imagePath);
              const copyBytes = new Uint8Array(data.byteLength);
              copyBytes.set(data);
              const url = URL.createObjectURL(new Blob([copyBytes], {type: mime}));
              urls.push(url);
              imgNode.src = url;
            }
          })().catch(() => {}),
        );
      }
      targetList.push(imgNode);
      return;
    }

    if (ALLOWED_HTML_TAGS.has(name)) {
      const safeEl: Extract<SafeNode, {type: 'element'}> = {
        type: 'element',
        tag: name,
        children: [],
      };
      const id = element.getAttribute('id') || element.getAttribute('name');
      if (id) safeEl.anchor = id;

      if (name === 'a' && element.hasAttribute('href')) {
        const href = element.getAttribute('href') ?? '';
        try {
          const target = book.chapters.indexOf(resolvePath(path, href));
          const hash = href.includes('#') ? decodeURIComponent(href.split('#').slice(1).join('#')) : '';
          if (target >= 0) {
            safeEl.internalLink = {chapter: target, hash};
          }
        } catch {
          /* Leave malformed and external links as text. */
        }
      }

      for (const child of Array.from(input.childNodes)) {
        copy(child, safeEl.children);
      }
      targetList.push(safeEl);
      return;
    }

    for (const child of Array.from(input.childNodes)) {
      copy(child, targetList);
    }
  }

  const rootNodes: SafeNode[] = [];
  if (source.body) {
    for (const child of Array.from(source.body.childNodes)) {
      copy(child, rootNodes);
    }
  }
  await Promise.all(pending);
  return rootNodes;
}

export async function renderComicPage(
  book: ReadableBook,
  path: string,
  urls: string[],
): Promise<{url: string; alt: string}> {
  const data = await book.zip.read(path);
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const url = URL.createObjectURL(new Blob([copy], {type: IMAGE_TYPES[ext(path)]}));
  urls.push(url);
  return {url, alt: book.names.get(path) || ''};
}

export function bookProgress(
  book: Pick<ReadableBook, 'chapters' | 'weights'>,
  index: number,
  fraction: number,
): number {
  const weights = book.weights || book.chapters.map(() => 1);
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return 0;
  const before = weights.slice(0, index).reduce((sum, value) => sum + value, 0);
  return Math.min(1, Math.max(0, (before + (weights[index] ?? 1) * (fraction || 0)) / total));
}

export async function estimateBookWordCount(book: ReadableBook): Promise<number> {
  if (book.comic || !book.chapters.length) return 0;
  const sampleCount = Math.min(book.chapters.length, 6);
  let sampleWords = 0;
  let sampleWeight = 0;

  for (let i = 0; i < sampleCount; i++) {
    const idx = Math.floor((i * book.chapters.length) / sampleCount);
    const path = book.chapters[idx];
    try {
      const markup = await book.zip.text(path);
      const doc = new DOMParser().parseFromString(markup, 'text/html');
      const text = (doc.body?.textContent || '').trim();
      const count = text ? text.split(/\s+/).length : 0;
      sampleWords += count;
      sampleWeight += book.weights[idx] || markup.length || 1;
    } catch {
      /* Ignore unreadable sample chapters. */
    }
  }

  if (!sampleWords || !sampleWeight) return 0;
  const totalWeight = book.weights.reduce((sum, w) => sum + w, 0);
  return Math.max(sampleWords, Math.round((sampleWords / sampleWeight) * totalWeight));
}

