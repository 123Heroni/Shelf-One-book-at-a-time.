export interface ZipEntry {
  flags: number;
  method: number;
  packed: number;
  size: number;
  local: number;
}

export interface ZipArchive {
  entries: Map<string, ZipEntry>;
  read: (path: string) => Promise<Uint8Array>;
  text: (path: string) => Promise<string>;
}

const decoder = new TextDecoder();

export function parseXml(markup: string): Document {
  return new DOMParser().parseFromString(markup, 'application/xml');
}

export function xmlNodes(root: Document | Element | null | undefined, name: string): Element[] {
  return root ? Array.from(root.getElementsByTagNameNS('*', name)) : [];
}

export function xmlFirst(root: Document | Element | null | undefined, name: string): Element | undefined {
  return xmlNodes(root, name)[0];
}

export function resolvePath(source: string, relative: string): string {
  const base = new URL(source.split('/').map(encodeURIComponent).join('/'), 'https://shelf.invalid/');
  const url = new URL(relative, base);
  if (url.origin !== base.origin) return '';
  return decodeURIComponent(url.pathname.slice(1));
}

export function sortedPaths(zip: ZipArchive, pattern: RegExp): string[] {
  return [...zip.entries.keys()]
    .filter((path) => pattern.test(path))
    .sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
}

async function readBlobBuffer(file: Blob | ArrayBuffer | Uint8Array): Promise<ArrayBuffer> {
  if (file instanceof ArrayBuffer) return file;
  if (file instanceof Uint8Array) {
    const copy = new Uint8Array(file.byteLength);
    copy.set(file);
    return copy.buffer;
  }
  return file.arrayBuffer();
}

export async function readZip(file: Blob | ArrayBuffer | Uint8Array): Promise<ZipArchive> {
  const buffer = await readBlobBuffer(file);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number): number => view.getUint16(at, true);
  const u32 = (at: number): number => view.getUint32(at, true);

  let end = bytes.length - 22;
  const minimum = Math.max(0, end - 65535);
  while (end >= minimum && !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)) {
    end--;
  }
  if (end < minimum) throw new Error('This is not a readable ZIP archive.');
  if (u16(end + 4) || u16(end + 6) || u16(end + 10) === 65535) {
    throw new Error('This archive uses an unsupported ZIP format.');
  }

  const entries = new Map<string, ZipEntry>();
  let offset = u32(end + 16);
  const totalEntries = u16(end + 10);
  for (let index = 0; index < totalEntries; index++) {
    if (offset + 46 > bytes.length || u32(offset) !== 0x02014b50) {
      throw new Error('The ZIP directory is damaged.');
    }
    const length = u16(offset + 28);
    const path = decoder.decode(bytes.subarray(offset + 46, offset + 46 + length));
    entries.set(path, {
      flags: u16(offset + 8),
      method: u16(offset + 10),
      packed: u32(offset + 20),
      size: u32(offset + 24),
      local: u32(offset + 42),
    });
    offset += 46 + length + u16(offset + 30) + u16(offset + 32);
  }

  async function read(path: string): Promise<Uint8Array> {
    const entry = entries.get(path);
    if (!entry) throw new Error('Missing file inside the archive.');
    if (entry.flags & 1) throw new Error('This archive is password-protected.');
    if (entry.size > 96 * 1024 * 1024) throw new Error('This archive entry is too large to preview.');
    const at = entry.local;
    if (at + 30 > bytes.length || u32(at) !== 0x04034b50) {
      throw new Error('This archive entry is damaged.');
    }
    const start = at + 30 + u16(at + 26) + u16(at + 28);
    const content = bytes.subarray(start, start + entry.packed);
    if (content.length !== entry.packed) throw new Error('This archive entry is incomplete.');
    if (entry.method === 0 && content.length === entry.size) return content;
    if (entry.method !== 8) throw new Error('This archive uses unsupported compression.');

    const sourceStream = new ReadableStream<BufferSource>({
      start(controller) {
        controller.enqueue(content);
        controller.close();
      },
    });
    const stream = sourceStream.pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const output = new Uint8Array(entry.size);
    let written = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (written + value.length > output.length) {
        await reader.cancel();
        throw new Error('This archive entry has an invalid size.');
      }
      output.set(value, written);
      written += value.length;
    }
    if (written !== output.length) throw new Error('This archive entry is incomplete.');
    return output;
  }

  return {
    entries,
    read,
    text: async (path: string) => decoder.decode(await read(path)),
  };
}
