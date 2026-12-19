import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {
  BadgeRecord,
  CategoryRecord,
  FactsCacheRecord,
  FinishedRecord,
  HabitRecord,
  HighlightRecord,
  LookupRecord,
  MetaRecord,
  NotebookRecord,
  ProfileRecord,
  RippleRecord,
  SessionRecord,
  SettingsRecord,
  ShelfDatabase,
  ShelfFileRecord,
  ThreadLinkRecord,
  ThreadRecord,
  WishlistRecord,
  WordRecord,
} from '../db/schema';
import {migrateHighlightsToThreadsAndRipples, normalizeNotebookRecord} from './rippleMigration';

export interface SerializedFileRecord extends Omit<ShelfFileRecord, 'file' | 'cover' | 'thumb'> {
  fileName: string;
  fileType: string;
  fileSize: number;
  fileLastModified: number;
  fileArchivePath?: string;
  coverArchivePath?: string;
  coverType?: string;
  thumbArchivePath?: string;
  thumbType?: string;
}

export interface BackupDataPayload {
  profile: ProfileRecord[];
  files: SerializedFileRecord[];
  sessions: SessionRecord[];
  highlights: HighlightRecord[];
  notebooks: NotebookRecord[];
  threads?: ThreadRecord[];
  ripples?: RippleRecord[];
  links?: ThreadLinkRecord[];
  words: WordRecord[];
  wishlist: WishlistRecord[];
  categories: CategoryRecord[];
  badges: BadgeRecord[];
  lookups: LookupRecord[];
  finished: FinishedRecord[];
  habit: HabitRecord[];
  settings: SettingsRecord[];
  factsCache: FactsCacheRecord[];
  meta: MetaRecord[];
}

export interface BackupManifest {
  format: 'shelf-backup';
  version: number;
  exportedAt: number;
  includeBookFiles: boolean;
  counts: {
    books: number;
    files: number;
    highlights: number;
    notebooks: number;
    threads?: number;
    ripples?: number;
    links?: number;
    words: number;
    sessions: number;
    wishlist: number;
  };
}

export interface BackupRestoreSummary {
  mode: 'merge' | 'replace';
  manifest: BackupManifest;
  restored: {
    files: number;
    highlights: number;
    notebooks: number;
    threads: number;
    ripples: number;
    links: number;
    words: number;
    sessions: number;
  };
}

export const LAST_BACKUP_META_KEY = 'last-backup-at';
export const BACKUP_REMINDER_DISMISSED_KEY = 'backup-reminder-dismissed-until';

function encodeKeySegment(id: string): string {
  return encodeURIComponent(id).replace(/%/g, '_');
}

async function blobToUint8(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Uint8Array(await new Response(blob).arrayBuffer());
}

export async function exportShelfBackup(
  database: ShelfDatabase,
  options: {includeBookFiles: boolean} = {includeBookFiles: true},
): Promise<{blob: Blob; filename: string; manifest: BackupManifest}> {
  const [
    profile,
    files,
    sessions,
    highlights,
    notebooks,
    threads,
    ripples,
    links,
    words,
    wishlist,
    categories,
    badges,
    lookups,
    finished,
    habit,
    settings,
    factsCache,
    meta,
  ] = await Promise.all([
    database.profile.toArray(),
    database.files.toArray(),
    database.sessions.toArray(),
    database.highlights.toArray(),
    database.notebooks.toArray(),
    database.threads ? database.threads.toArray() : Promise.resolve([] as ThreadRecord[]),
    database.ripples ? database.ripples.toArray() : Promise.resolve([] as RippleRecord[]),
    database.links ? database.links.toArray() : Promise.resolve([] as ThreadLinkRecord[]),
    database.words.toArray(),
    database.wishlist.toArray(),
    database.categories.toArray(),
    database.badges.toArray(),
    database.lookups.toArray(),
    database.finished.toArray(),
    database.habit.toArray(),
    database.settings.toArray(),
    database.factsCache.toArray(),
    database.meta.toArray(),
  ]);

  const archiveEntries: Record<string, Uint8Array> = {};
  const serializedFiles: SerializedFileRecord[] = [];

  for (const item of files) {
    const {file, cover, thumb, ...rest} = item;
    const safeKey = encodeKeySegment(item.id);
    const metaEntry: SerializedFileRecord = {
      ...rest,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size,
      fileLastModified: file.lastModified || item.added || Date.now(),
    };

    if (options.includeBookFiles) {
      const filePath = `files/${safeKey}/${file.name.replace(/[/\\]/g, '_')}`;
      archiveEntries[filePath] = await blobToUint8(file);
      metaEntry.fileArchivePath = filePath;
    }

    if (cover) {
      const coverPath = `covers/${safeKey}-cover.bin`;
      archiveEntries[coverPath] = await blobToUint8(cover);
      metaEntry.coverArchivePath = coverPath;
      metaEntry.coverType = cover.type || 'image/jpeg';
    }

    if (thumb) {
      const thumbPath = `covers/${safeKey}-thumb.bin`;
      archiveEntries[thumbPath] = await blobToUint8(thumb);
      metaEntry.thumbArchivePath = thumbPath;
      metaEntry.thumbType = thumb.type || 'image/webp';
    }

    serializedFiles.push(metaEntry);
  }

  const now = Date.now();
  const activeThreads = threads.filter((t) => !t.deletedAt);
  const activeRipples = ripples.filter((r) => !r.deletedAt);
  const activeLinks = links.filter((l) => !l.deletedAt);
  const manifest: BackupManifest = {
    format: 'shelf-backup',
    version: 3,
    exportedAt: now,
    includeBookFiles: options.includeBookFiles,
    counts: {
      books: files.filter((f) => f.kind === 'Books' && !f.deletedAt).length,
      files: files.filter((f) => !f.deletedAt).length,
      highlights: activeThreads.length || highlights.filter((h) => !h.deletedAt).length,
      notebooks: notebooks.filter((n) => !n.deletedAt).length,
      threads: activeThreads.length,
      ripples: activeRipples.length,
      links: activeLinks.length,
      words: words.filter((w) => !w.deletedAt).length,
      sessions: sessions.filter((s) => !s.deletedAt).length,
      wishlist: wishlist.filter((w) => !w.deletedAt).length,
    },
  };

  const payload: BackupDataPayload = {
    profile,
    files: serializedFiles,
    sessions,
    highlights,
    notebooks,
    threads,
    ripples,
    links,
    words,
    wishlist,
    categories,
    badges,
    lookups,
    finished,
    habit,
    settings,
    factsCache,
    meta,
  };

  archiveEntries['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  archiveEntries['data.json'] = strToU8(JSON.stringify(payload));

  const zipped = zipSync(archiveEntries, {level: 6});
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  const blob = new Blob([copy], {type: 'application/zip'});

  await database.meta.put({key: LAST_BACKUP_META_KEY, value: now});

  const dateTag = new Date(now).toLocaleDateString('en-CA');
  const filename = options.includeBookFiles
    ? `shelf-backup-${dateTag}.shelf`
    : `shelf-notes-${dateTag}.shelf`;

  return {blob, filename, manifest};
}

function parseArchive(bytes: Uint8Array): {
  entries: Record<string, Uint8Array>;
  manifest: BackupManifest;
  payload: BackupDataPayload;
} {
  const entries = unzipSync(bytes);
  const manifestBytes = entries['manifest.json'];
  const dataBytes = entries['data.json'];
  if (!manifestBytes || !dataBytes) {
    throw new Error('This file is not a valid Shelf backup.');
  }

  const manifest = JSON.parse(strFromU8(manifestBytes)) as BackupManifest;
  if (manifest.format !== 'shelf-backup') {
    throw new Error('Unrecognized Shelf backup format.');
  }

  const payload = JSON.parse(strFromU8(dataBytes)) as BackupDataPayload;
  return {entries, manifest, payload};
}

export async function inspectShelfBackup(blob: Blob): Promise<BackupManifest> {
  const bytes = await blobToUint8(blob);
  const {manifest} = parseArchive(bytes);
  return manifest;
}

function mergeByUpdatedAt<T extends {id: string; updatedAt?: number}>(
  existing: T[],
  incoming: T[],
): T[] {
  const map = new Map<string, T>();
  for (const row of existing) {
    map.set(row.id, row);
  }
  for (const row of incoming) {
    const prev = map.get(row.id);
    if (!prev || (row.updatedAt ?? 0) >= (prev.updatedAt ?? 0)) {
      map.set(row.id, row);
    }
  }
  return Array.from(map.values());
}

function hydrateFileRecord(
  entry: SerializedFileRecord,
  archiveEntries: Record<string, Uint8Array>,
  existingRecord?: ShelfFileRecord,
): ShelfFileRecord | null {
  const {
    fileName,
    fileType,
    fileSize,
    fileLastModified,
    fileArchivePath,
    coverArchivePath,
    coverType,
    thumbArchivePath,
    thumbType,
    ...rest
  } = entry;

  let file: File | undefined;
  if (fileArchivePath && archiveEntries[fileArchivePath]) {
    const raw = archiveEntries[fileArchivePath];
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    file = new File([copy], fileName, {type: fileType, lastModified: fileLastModified});
  } else if (existingRecord?.file) {
    file = existingRecord.file;
  } else {
    // Metadata-only stub file when restoring small backups without binary books
    file = new File([], fileName, {type: fileType, lastModified: fileLastModified});
    Object.defineProperty(file, 'size', {value: fileSize});
  }

  let cover: Blob | undefined = existingRecord?.cover;
  if (coverArchivePath && archiveEntries[coverArchivePath]) {
    const raw = archiveEntries[coverArchivePath];
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    cover = new Blob([copy], {type: coverType || 'image/jpeg'});
  }

  let thumb: Blob | undefined = existingRecord?.thumb;
  if (thumbArchivePath && archiveEntries[thumbArchivePath]) {
    const raw = archiveEntries[thumbArchivePath];
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    thumb = new Blob([copy], {type: thumbType || 'image/webp'});
  }

  return {
    ...rest,
    file,
    cover,
    thumb,
    saved: true,
  };
}

export async function importShelfBackup(
  database: ShelfDatabase,
  blob: Blob,
  mode: 'merge' | 'replace',
): Promise<BackupRestoreSummary> {
  const bytes = await blobToUint8(blob);
  const {entries, manifest, payload} = parseArchive(bytes);

  const tables = [
    database.profile,
    database.files,
    database.sessions,
    database.highlights,
    database.notebooks,
    database.threads,
    database.ripples,
    database.links,
    database.words,
    database.wishlist,
    database.categories,
    database.badges,
    database.lookups,
    database.finished,
    database.habit,
    database.settings,
    database.factsCache,
    database.meta,
  ].filter(Boolean);

  let finalThreadCount = (payload.threads || []).length;
  let finalRippleCount = (payload.ripples || []).length;
  const finalLinkCount = (payload.links || []).length;

  await database.transaction('rw', tables, async () => {
    const incomingNotebooks = (payload.notebooks || []).map((nb) => normalizeNotebookRecord(nb));
    const incomingThreads = payload.threads || [];
    const incomingRipples = payload.ripples || [];
    const incomingLinks = payload.links || [];

    const hydratedFilesForMigration = (payload.files || [])
      .map((entry) => hydrateFileRecord(entry, entries))
      .filter((item): item is ShelfFileRecord => Boolean(item));

    // Migrate any legacy highlights present in the backup into threads/ripples
    const migrated = migrateHighlightsToThreadsAndRipples({
      files: hydratedFilesForMigration,
      notebooks: incomingNotebooks,
      highlights: payload.highlights || [],
      threads: incomingThreads,
      ripples: incomingRipples,
    });
    finalThreadCount = migrated.threads.length;
    finalRippleCount = migrated.ripples.length;

    if (mode === 'replace') {
      await Promise.all(tables.map((t) => t.clear()));

      if (payload.profile?.length) await database.profile.bulkPut(payload.profile);
      if (hydratedFilesForMigration.length) await database.files.bulkPut(hydratedFilesForMigration);
      if (payload.sessions?.length) await database.sessions.bulkPut(payload.sessions);
      if (payload.highlights?.length) await database.highlights.bulkPut(payload.highlights);
      if (migrated.notebooks.length) await database.notebooks.bulkPut(migrated.notebooks);
      if (database.threads && migrated.threads.length) await database.threads.bulkPut(migrated.threads);
      if (database.ripples && migrated.ripples.length) await database.ripples.bulkPut(migrated.ripples);
      if (database.links && incomingLinks.length) await database.links.bulkPut(incomingLinks);
      if (payload.words?.length) await database.words.bulkPut(payload.words);
      if (payload.wishlist?.length) await database.wishlist.bulkPut(payload.wishlist);
      if (payload.categories?.length) await database.categories.bulkPut(payload.categories);
      if (payload.badges?.length) await database.badges.bulkPut(payload.badges);
      if (payload.lookups?.length) await database.lookups.bulkPut(payload.lookups);
      if (payload.finished?.length) await database.finished.bulkPut(payload.finished);
      if (payload.habit?.length) await database.habit.bulkPut(payload.habit);
      if (payload.settings?.length) await database.settings.bulkPut(payload.settings);
      if (payload.factsCache?.length) await database.factsCache.bulkPut(payload.factsCache);
      if (payload.meta?.length) await database.meta.bulkPut(payload.meta);
    } else {
      const [
        exProfile,
        exFiles,
        exSessions,
        exHighlights,
        exNotebooks,
        exThreads,
        exRipples,
        exLinks,
        exWords,
        exWishlist,
        exCategories,
        exBadges,
        exLookups,
        exFinished,
        exHabit,
      ] = await Promise.all([
        database.profile.toArray(),
        database.files.toArray(),
        database.sessions.toArray(),
        database.highlights.toArray(),
        database.notebooks.toArray(),
        database.threads ? database.threads.toArray() : Promise.resolve([] as ThreadRecord[]),
        database.ripples ? database.ripples.toArray() : Promise.resolve([] as RippleRecord[]),
        database.links ? database.links.toArray() : Promise.resolve([] as ThreadLinkRecord[]),
        database.words.toArray(),
        database.wishlist.toArray(),
        database.categories.toArray(),
        database.badges.toArray(),
        database.lookups.toArray(),
        database.finished.toArray(),
        database.habit.get('default'),
      ]);

      const exFileMap = new Map(exFiles.map((f) => [f.id, f]));
      const mergedFiles: ShelfFileRecord[] = [...exFiles];
      const mergedFileMap = new Map(mergedFiles.map((f) => [f.id, f]));

      for (const incoming of payload.files || []) {
        const existing = exFileMap.get(incoming.id);
        const hydrated = hydrateFileRecord(incoming, entries, existing);
        if (!hydrated) continue;
        if (!existing || (incoming.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
          // Prefer keeping actual binary File if local has real bytes and incoming doesn't
          if (
            existing &&
            existing.file.size > 0 &&
            (!incoming.fileArchivePath || !entries[incoming.fileArchivePath])
          ) {
            hydrated.file = existing.file;
          }
          mergedFileMap.set(hydrated.id, hydrated);
        }
      }

      if (payload.profile?.length) {
        await database.profile.bulkPut(mergeByUpdatedAt(exProfile, payload.profile));
      }
      if (mergedFileMap.size) {
        await database.files.bulkPut(Array.from(mergedFileMap.values()));
      }
      if (payload.sessions?.length) {
        await database.sessions.bulkPut(mergeByUpdatedAt(exSessions, payload.sessions));
      }
      if (payload.highlights?.length) {
        await database.highlights.bulkPut(mergeByUpdatedAt(exHighlights, payload.highlights));
      }
      if (migrated.notebooks.length) {
        // Enforce one notebook per bookId when merging
        const mergedNbs = mergeByUpdatedAt(
          exNotebooks.map((nb) => normalizeNotebookRecord(nb)),
          migrated.notebooks,
        );
        const byBookId = new Map<string, NotebookRecord>();
        for (const nb of mergedNbs) {
          const prev = byBookId.get(nb.bookId);
          if (!prev || nb.updatedAt >= prev.updatedAt) {
            byBookId.set(nb.bookId, nb);
          }
        }
        await database.notebooks.bulkPut([...byBookId.values()]);
      }
      if (database.threads && migrated.threads.length) {
        await database.threads.bulkPut(mergeByUpdatedAt(exThreads, migrated.threads));
      }
      if (database.ripples && migrated.ripples.length) {
        await database.ripples.bulkPut(mergeByUpdatedAt(exRipples, migrated.ripples));
      }
      if (database.links && incomingLinks.length) {
        await database.links.bulkPut(mergeByUpdatedAt(exLinks, incomingLinks));
      }
      if (payload.words?.length) {
        await database.words.bulkPut(mergeByUpdatedAt(exWords, payload.words));
      }
      if (payload.wishlist?.length) {
        await database.wishlist.bulkPut(mergeByUpdatedAt(exWishlist, payload.wishlist));
      }
      if (payload.categories?.length) {
        await database.categories.bulkPut(mergeByUpdatedAt(exCategories, payload.categories));
      }
      if (payload.badges?.length) {
        await database.badges.bulkPut(mergeByUpdatedAt(exBadges, payload.badges));
      }
      if (payload.lookups?.length) {
        await database.lookups.bulkPut(mergeByUpdatedAt(exLookups, payload.lookups));
      }
      if (payload.finished?.length) {
        await database.finished.bulkPut(mergeByUpdatedAt(exFinished, payload.finished));
      }
      if (payload.habit?.length) {
        const incomingHabit = payload.habit[0];
        if (exHabit && incomingHabit) {
          const mergedDays = {...exHabit.data.days};
          for (const [k, v] of Object.entries(incomingHabit.data.days || {})) {
            mergedDays[k] = Math.max(mergedDays[k] || 0, v);
          }
          await database.habit.put({
            id: 'default',
            data: {
              ...exHabit.data,
              goal: exHabit.data.goal || incomingHabit.data.goal,
              days: mergedDays,
              quiz: {
                run: Math.max(exHabit.data.quiz.run, incomingHabit.data.quiz.run),
                best: Math.max(exHabit.data.quiz.best, incomingHabit.data.quiz.best),
              },
            },
          });
        } else if (incomingHabit) {
          await database.habit.put(incomingHabit);
        }
      }
      if (payload.settings?.length && !(await database.settings.get('default'))) {
        await database.settings.put(payload.settings[0]);
      }
    }

    await database.meta.put({key: LAST_BACKUP_META_KEY, value: Date.now()});
  });

  return {
    mode,
    manifest,
    restored: {
      files: (payload.files || []).length,
      highlights: (payload.highlights || []).length,
      notebooks: (payload.notebooks || []).length,
      threads: finalThreadCount,
      ripples: finalRippleCount,
      links: finalLinkCount,
      words: (payload.words || []).length,
      sessions: (payload.sessions || []).length,
    },
  };
}

export type BackupPromptReason =
  | {
      kind: 'first-finished' | 'seven-day-streak' | 'twenty-notes' | 'thirty-days';
      headline: string;
      body: string;
    }
  | null;

export function getBackupPromptReason(params: {
  lastBackupAt: number | null;
  dismissedUntil: number;
  booksCount: number;
  finishedCount?: number;
  streakDays?: number;
  notesAndHighlightsCount: number;
  nowMs?: number;
}): BackupPromptReason {
  const now = params.nowMs ?? Date.now();
  if (params.dismissedUntil > now) return null;

  const thirtyDaysMs = 30 * 86_400_000;
  if (params.lastBackupAt && now - params.lastBackupAt <= thirtyDaysMs) {
    return null;
  }

  if ((params.finishedCount ?? 0) >= 1 && !params.lastBackupAt) {
    return {
      kind: 'first-finished',
      headline: 'First book finished. Lock in the memory.',
      body: 'Save a single .shelf backup file so your finish, highlights, and notes stay safe forever.',
    };
  }

  if ((params.streakDays ?? 0) >= 7 && !params.lastBackupAt) {
    return {
      kind: 'seven-day-streak',
      headline: '7-day streak unlocked. Back up your progress?',
      body: 'Export one portable .shelf file to keep your reading streak and notes protected.',
    };
  }

  if (params.notesAndHighlightsCount >= 20 && !params.lastBackupAt) {
    return {
      kind: 'twenty-notes',
      headline: '20+ highlights and notes saved.',
      body: 'Your Shelf is full of good thinking. Back it up into one .shelf file anytime.',
    };
  }

  if (params.lastBackupAt && now - params.lastBackupAt > thirtyDaysMs) {
    return {
      kind: 'thirty-days',
      headline: 'Time for a quick Shelf check-in.',
      body: 'It has been over 30 days since your last backup. Keep your library safe.',
    };
  }

  if (!params.lastBackupAt && (params.booksCount >= 3 || params.notesAndHighlightsCount >= 10)) {
    return {
      kind: 'thirty-days',
      headline: 'Keep your Shelf safe',
      body: 'Back up your books, highlights, and notes into one portable .shelf file.',
    };
  }

  return null;
}

export function shouldShowBackupReminder(params: {
  lastBackupAt: number | null;
  dismissedUntil: number;
  booksCount: number;
  finishedCount?: number;
  streakDays?: number;
  notesAndHighlightsCount: number;
  nowMs?: number;
}): boolean {
  return getBackupPromptReason(params) !== null;
}
