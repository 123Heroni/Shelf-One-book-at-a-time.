export type FileKind = 'Books' | 'Documents' | 'Images' | 'Media' | 'Other';

export const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
};

export const MEDIA_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  opus: 'audio/ogg',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};

export const TEXT_TYPES = new Set(
  'txt md markdown csv tsv json xml yaml yml log ini css js ts jsx tsx html htm py java c cpp h rs go sh sql srt vtt rtf'.split(
    ' ',
  ),
);

export const OFFICE_TYPES = new Set(['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp']);

export function ext(name: string): string {
  return name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';
}

export function basicName(name: string): string {
  return name.replace(/\.[^.]+$/, '') || name;
}

export function kind(file: Pick<File, 'name' | 'type'>): FileKind {
  const type = ext(file.name);
  if (type === 'epub' || type === 'cbz') return 'Books';
  if (Object.hasOwn(IMAGE_TYPES, type)) return 'Images';
  if (Object.hasOwn(MEDIA_TYPES, type)) return 'Media';
  if (TEXT_TYPES.has(type) || type === 'pdf' || OFFICE_TYPES.has(type) || file.type.startsWith('text/')) {
    return 'Documents';
  }
  return 'Other';
}

export function formatSize(size: number): string {
  if (size >= 1048576) return `${(size / 1048576).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

export function fileRecordId(file: Pick<File, 'name' | 'size' | 'lastModified'>): string {
  return JSON.stringify([file.name, file.size, file.lastModified]);
}

export async function createThumbnail(blob: Blob | null | undefined): Promise<Blob | null> {
  if (!blob || typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && blob.size < 400 * 1024) {
      bitmap.close();
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  } catch {
    return null;
  }
}

export function triggerFileDownload(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

