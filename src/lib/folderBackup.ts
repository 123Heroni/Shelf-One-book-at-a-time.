import {db, ShelfDatabase} from '../db/schema';
import {exportShelfBackup} from './backup';

export const AUTO_BACKUP_HANDLE_KEY = 'auto-backup-folder-handle';
export const AUTO_BACKUP_AT_KEY = 'last-auto-backup-at';
export const WEEKLY_INTERVAL_MS = 7 * 86_400_000;

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {mode?: 'read' | 'readwrite'}) => Promise<FileSystemDirectoryHandle>;
}

interface PermissionCapableHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc?: {mode?: 'read' | 'readwrite'}) => Promise<PermissionState>;
  requestPermission?: (desc?: {mode?: 'read' | 'readwrite'}) => Promise<PermissionState>;
}

export function isFolderAutoBackupSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const isTouchSmall =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad/i.test(navigator.userAgent);
  return !isTouchSmall && typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

export interface AutoBackupState {
  supported: boolean;
  folderName: string | null;
  lastAutoBackupAt: number | null;
}

export async function getAutoBackupState(
  database: ShelfDatabase = db,
): Promise<AutoBackupState> {
  const supported = isFolderAutoBackupSupported();
  try {
    const [handleRec, atRec] = await Promise.all([
      database.meta.get(AUTO_BACKUP_HANDLE_KEY),
      database.meta.get(AUTO_BACKUP_AT_KEY),
    ]);
    const handle = handleRec?.value as FileSystemDirectoryHandle | undefined;
    const lastAutoBackupAt = typeof atRec?.value === 'number' ? atRec.value : null;
    return {
      supported,
      folderName: handle?.name || null,
      lastAutoBackupAt,
    };
  } catch {
    return {supported, folderName: null, lastAutoBackupAt: null};
  }
}

export async function pickAutoBackupFolder(
  database: ShelfDatabase = db,
): Promise<{folderName: string; lastAutoBackupAt: number}> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) {
    throw new Error('Folder auto-backup is only supported in Chromium desktop browsers.');
  }
  const handle = await picker({mode: 'readwrite'});
  await database.meta.put({key: AUTO_BACKUP_HANDLE_KEY, value: handle});
  const ts = await writeBackupToFolder(handle, database);
  return {folderName: handle.name, lastAutoBackupAt: ts};
}

export async function disconnectAutoBackupFolder(
  database: ShelfDatabase = db,
): Promise<void> {
  await database.meta.delete(AUTO_BACKUP_HANDLE_KEY);
}

export async function writeBackupToFolder(
  handle: FileSystemDirectoryHandle,
  database: ShelfDatabase = db,
): Promise<number> {
  const permHandle = handle as PermissionCapableHandle;
  if (permHandle.queryPermission) {
    let status = await permHandle.queryPermission({mode: 'readwrite'});
    if (status !== 'granted' && permHandle.requestPermission) {
      status = await permHandle.requestPermission({mode: 'readwrite'});
    }
    if (status !== 'granted') {
      throw new Error('Folder write permission was not granted.');
    }
  }

  const {blob, filename, manifest} = await exportShelfBackup(database, {includeBookFiles: true});
  const fileHandle = await handle.getFileHandle(filename, {create: true});
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();

  await database.meta.put({key: AUTO_BACKUP_AT_KEY, value: manifest.exportedAt});
  return manifest.exportedAt;
}

export async function runWeeklyFolderAutoBackupIfDue(
  database: ShelfDatabase = db,
  nowMs: number = Date.now(),
): Promise<number | null> {
  if (!isFolderAutoBackupSupported()) return null;
  try {
    const [handleRec, atRec] = await Promise.all([
      database.meta.get(AUTO_BACKUP_HANDLE_KEY),
      database.meta.get(AUTO_BACKUP_AT_KEY),
    ]);
    const handle = handleRec?.value as PermissionCapableHandle | undefined;
    if (!handle) return null;

    const lastAt = typeof atRec?.value === 'number' ? atRec.value : 0;
    if (lastAt && nowMs - lastAt < WEEKLY_INTERVAL_MS) return null;

    // Only run silently in the background when permission is already granted (no surprise prompts)
    if (handle.queryPermission) {
      const status = await handle.queryPermission({mode: 'readwrite'});
      if (status !== 'granted') return null;
    }

    return await writeBackupToFolder(handle, database);
  } catch {
    return null;
  }
}

export async function runManualFolderBackupNow(
  database: ShelfDatabase = db,
): Promise<number> {
  const handleRec = await database.meta.get(AUTO_BACKUP_HANDLE_KEY);
  const handle = handleRec?.value as FileSystemDirectoryHandle | undefined;
  if (!handle) {
    throw new Error('No auto-backup folder selected yet.');
  }
  return writeBackupToFolder(handle, database);
}
