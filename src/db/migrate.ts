import {DEFAULT_HABIT, HabitData, HistoryFactItem} from '../lib/habit';
import {DEFAULT_SETTINGS, DisplaySettings, ShelfDatabase, ShelfFileRecord} from './schema';

const PROTOTYPE_DB_NAME = 'shelf-offline-v1';
const PROTOTYPE_STORE = 'files';
const MIGRATION_KEY = 'migrated-from-prototype-v1';

async function readPrototypeIndexedDb(): Promise<ShelfFileRecord[]> {
  if (typeof indexedDB === 'undefined') return [];

  if (typeof indexedDB.databases === 'function') {
    try {
      const dbs = await indexedDB.databases();
      const exists = dbs.some((entry) => entry.name === PROTOTYPE_DB_NAME);
      if (!exists) return [];
    } catch {
      /* Continue with direct open fallback. */
    }
  }

  return new Promise<ShelfFileRecord[]>((resolve) => {
    let createdNew = false;
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(PROTOTYPE_DB_NAME, 1);
    } catch {
      resolve([]);
      return;
    }

    request.onupgradeneeded = () => {
      createdNew = true;
      if (!request.result.objectStoreNames.contains(PROTOTYPE_STORE)) {
        request.result.createObjectStore(PROTOTYPE_STORE, {keyPath: 'id'});
      }
    };

    request.onerror = () => resolve([]);

    request.onsuccess = () => {
      const connection = request.result;
      if (createdNew || !connection.objectStoreNames.contains(PROTOTYPE_STORE)) {
        connection.close();
        if (createdNew) {
          try {
            indexedDB.deleteDatabase(PROTOTYPE_DB_NAME);
          } catch {
            /* Ignore cleanup failure. */
          }
        }
        resolve([]);
        return;
      }

      try {
        const tx = connection.transaction(PROTOTYPE_STORE, 'readonly');
        const store = tx.objectStore(PROTOTYPE_STORE);
        const getAllReq = store.getAll();
        tx.oncomplete = () => {
          const items = (getAllReq.result as ShelfFileRecord[]) || [];
          connection.close();
          resolve(items);
        };
        tx.onerror = () => {
          connection.close();
          resolve([]);
        };
        tx.onabort = () => {
          connection.close();
          resolve([]);
        };
      } catch {
        connection.close();
        resolve([]);
      }
    };
  });
}

function safeParseJson<T>(raw: string | null): Partial<T> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Partial<T>) : null;
  } catch {
    return null;
  }
}

export async function migrateFromPrototype(targetDb: ShelfDatabase): Promise<void> {
  const alreadyMigrated = await targetDb.meta.get(MIGRATION_KEY);
  if (alreadyMigrated?.value === true) return;

  // 1. Migrate IndexedDB files
  const legacyFiles = await readPrototypeIndexedDb();
  if (legacyFiles.length > 0) {
    const existingIds = new Set(await targetDb.files.toCollection().primaryKeys());
    const toInsert = legacyFiles
      .filter((item) => item && typeof item.id === 'string' && !existingIds.has(item.id))
      .map((item) => ({...item, saved: true}));
    if (toInsert.length > 0) {
      await targetDb.files.bulkPut(toInsert);
    }
  }

  // 2. Migrate localStorage shelf-settings
  if (typeof localStorage !== 'undefined') {
    const existingSettings = await targetDb.settings.get('default');
    const legacySettings = safeParseJson<DisplaySettings>(localStorage.getItem('shelf-settings'));
    if (!existingSettings && legacySettings) {
      await targetDb.settings.put({
        id: 'default',
        data: {...DEFAULT_SETTINGS, ...legacySettings},
      });
    }

    // 3. Migrate localStorage shelf-habit
    const existingHabit = await targetDb.habit.get('default');
    const legacyHabit = safeParseJson<HabitData>(localStorage.getItem('shelf-habit'));
    if (!existingHabit && legacyHabit) {
      await targetDb.habit.put({
        id: 'default',
        data: {
          ...DEFAULT_HABIT,
          ...legacyHabit,
          days: legacyHabit.days || {},
          words: Array.isArray(legacyHabit.words) ? legacyHabit.words : [],
          quiz: {
            run: legacyHabit.quiz?.run || 0,
            best: legacyHabit.quiz?.best || 0,
          },
        },
      });
    }

    // 4. Migrate localStorage shelf-facts
    const legacyFacts = safeParseJson<{key?: string; items?: HistoryFactItem[]}>(
      localStorage.getItem('shelf-facts'),
    );
    if (legacyFacts?.key && Array.isArray(legacyFacts.items)) {
      const existingCache = await targetDb.factsCache.get(legacyFacts.key);
      if (!existingCache) {
        await targetDb.factsCache.put({
          key: legacyFacts.key,
          items: legacyFacts.items,
        });
      }
    }
  }

  await targetDb.meta.put({key: MIGRATION_KEY, value: true});
}
