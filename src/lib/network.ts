import {bookDownloadUrl, bookFileName, CatalogBook} from '../data/catalog';
import {dayKey, HistoryFactItem} from './habit';

export const HEAVY_NEWS_PATTERN =
  /\b(kill|killed|killing|dead|deaths?|died|dies|massacre|bomb|bombing|terror|attack|shooting|murder|crash|earthquake|fire|genocide|execut|assassinat|suicide|hostage|explosion|sinks|sank|casualt|wounded|injur|rape|abuse|famine|epidemic|plague)/i;

interface WikipediaOnThisDayPage {
  title?: string;
  titles?: {normalized?: string};
  thumbnail?: {source?: string};
  content_urls?: {desktop?: {page?: string}};
}

interface WikipediaOnThisDayEvent {
  year?: number;
  text?: string;
  pages?: WikipediaOnThisDayPage[];
}

interface WikipediaOnThisDayResponse {
  selected?: WikipediaOnThisDayEvent[];
}

export async function fetchLiveFacts(now: Date = new Date()): Promise<HistoryFactItem[]> {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const response = await fetch(
    `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${month}/${day}`,
    {signal: AbortSignal.timeout(12000)},
  );
  if (!response.ok) throw new Error('Feed unavailable');
  const data = (await response.json()) as WikipediaOnThisDayResponse;
  const thisYear = now.getFullYear();

  return (data.selected || [])
    .filter(
      (event): event is WikipediaOnThisDayEvent & {year: number; text: string} =>
        Number.isInteger(event.year) &&
        (event.year as number) <= thisYear - 15 &&
        Boolean(event.text) &&
        !HEAVY_NEWS_PATTERN.test(event.text as string),
    )
    .map((event) => {
      const page = (event.pages || []).find((entry) => entry.thumbnail) || (event.pages || [])[0] || {};
      return {
        year: event.year,
        text: event.text,
        image: page.thumbnail?.source || '',
        link: page.content_urls?.desktop?.page || '',
        topic: (page.titles?.normalized || page.title || '').replace(/_/g, ' '),
      };
    })
    .filter((item) => item.text.length > 0 && item.text.length < 400)
    .slice(0, 10);
}

export interface WiktionarySense {
  partOfSpeech: string;
  definition: string;
}

interface WiktionaryDefinitionEntry {
  partOfSpeech?: string;
  definitions?: Array<{definition?: string}>;
}

type WiktionaryResponse = Record<string, WiktionaryDefinitionEntry[]>;

export async function lookUpWord(word: string): Promise<WiktionarySense[]> {
  for (const variant of [...new Set([word.toLowerCase(), word])]) {
    const response = await fetch(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(variant)}`,
      {signal: AbortSignal.timeout(10000)},
    );
    if (response.status === 404) continue;
    if (!response.ok) throw new Error('Lookup failed');
    const data = (await response.json()) as WiktionaryResponse;
    const plain = (html: string): string =>
      new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
    const senses: WiktionarySense[] = [];
    for (const part of data.en || []) {
      for (const sense of part.definitions || []) {
        const text = plain(sense.definition || '');
        if (text) {
          senses.push({partOfSpeech: part.partOfSpeech || '', definition: text});
        }
      }
    }
    if (senses.length) return senses.slice(0, 3);
  }
  return [];
}

export async function downloadStandardEbook(entry: CatalogBook): Promise<File> {
  const response = await fetch(bookDownloadUrl(entry), {signal: AbortSignal.timeout(90000)});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    throw new Error('Not an EPUB');
  }
  return new File([blob], bookFileName(entry), {type: 'application/epub+zip', lastModified: 0});
}

export {dayKey};
