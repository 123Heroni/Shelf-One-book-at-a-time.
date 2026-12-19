import {ShelfFileRecord} from '../db/schema';
import {ext, IMAGE_TYPES} from './files';

const coverCache = new Map<string, string | null>();

export function getCoverUrl(item: ShelfFileRecord): string | null {
  if (coverCache.has(item.id)) {
    return coverCache.get(item.id) ?? null;
  }
  const imageMime = IMAGE_TYPES[ext(item.file.name)];
  const source =
    item.thumb || item.cover || (imageMime ? item.file.slice(0, item.file.size, imageMime) : null);
  const url = source ? URL.createObjectURL(source) : null;
  coverCache.set(item.id, url);
  return url;
}

export function forgetCoverUrl(id: string): void {
  const url = coverCache.get(id);
  if (url) URL.revokeObjectURL(url);
  coverCache.delete(id);
}
