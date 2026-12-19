import {beforeEach, describe, expect, it, vi} from 'vitest';
import {migrateFromPrototype} from '../migrate';
import {DEFAULT_SETTINGS, ShelfDatabase, ShelfFileRecord} from '../schema';

describe('migrateFromPrototype', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('migrates localStorage settings, habit, facts, and legacy IDB files once', async () => {
    localStorage.setItem(
      'shelf-settings',
      JSON.stringify({theme: 'sepia', font: 'sans', size: 24}),
    );
    localStorage.setItem(
      'shelf-habit',
      JSON.stringify({
        goal: 15,
        days: {'2026-11-25': 900},
        words: [{term: 'Serendipity', kind: 'Word', meaning: 'Happy accident', added: 1, box: 1, due: 2}],
        quiz: {run: 2, best: 5},
        celebrated: '2026-11-25',
      }),
    );
    localStorage.setItem(
      'shelf-facts',
      JSON.stringify({
        key: '2026-11-26',
        items: [{year: 1960, text: 'Nigeria became independent.'}],
      }),
    );

    const legacyRecord: ShelfFileRecord = {
      id: '["book.epub",100,0]',
      file: new File(['hello'], 'book.epub', {type: 'application/epub+zip'}),
      kind: 'Books',
      title: 'Legacy Book',
      added: 12345,
      saved: true,
      chapter: 2,
      progress: 0.4,
    };

    // Mock indexedDB.open for shelf-offline-v1
    const mockOpen = vi.fn(() => {
      const req: Record<string, unknown> = {
        result: {
          objectStoreNames: {contains: (name: string) => name === 'files'},
          close: vi.fn(),
          transaction: () => {
            const tx: Record<string, unknown> = {
              objectStore: () => ({
                getAll: () => ({result: [legacyRecord]}),
              }),
            };
            queueMicrotask(() => {
              if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
            });
            return tx;
          },
        },
      };
      queueMicrotask(() => {
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
      });
      return req;
    });

    vi.stubGlobal('indexedDB', {
      databases: vi.fn(async () => [{name: 'shelf-offline-v1', version: 1}]),
      open: mockOpen,
      deleteDatabase: vi.fn(),
    });

    const filesPut: ShelfFileRecord[] = [];
    const settingsPut: unknown[] = [];
    const habitPut: unknown[] = [];
    const factsPut: unknown[] = [];
    const metaStore = new Map<string, unknown>();

    const mockDb = {
      meta: {
        get: async (k: string) => (metaStore.has(k) ? {key: k, value: metaStore.get(k)} : undefined),
        put: async (entry: {key: string; value: unknown}) => {
          metaStore.set(entry.key, entry.value);
        },
      },
      files: {
        toCollection: () => ({primaryKeys: async () => []}),
        bulkPut: async (items: ShelfFileRecord[]) => {
          filesPut.push(...items);
        },
      },
      settings: {
        get: async () => undefined,
        put: async (entry: unknown) => {
          settingsPut.push(entry);
        },
      },
      habit: {
        get: async () => undefined,
        put: async (entry: unknown) => {
          habitPut.push(entry);
        },
      },
      factsCache: {
        get: async () => undefined,
        put: async (entry: unknown) => {
          factsPut.push(entry);
        },
      },
    } as unknown as ShelfDatabase;

    await migrateFromPrototype(mockDb);

    expect(filesPut).toHaveLength(1);
    expect(filesPut[0].title).toBe('Legacy Book');
    expect(settingsPut[0]).toEqual({
      id: 'default',
      data: {...DEFAULT_SETTINGS, theme: 'sepia', font: 'sans', size: 24},
    });
    expect(habitPut[0]).toMatchObject({
      id: 'default',
      data: {goal: 15, days: {'2026-11-25': 900}, quiz: {run: 2, best: 5}},
    });
    expect(factsPut[0]).toEqual({
      key: '2026-11-26',
      items: [{year: 1960, text: 'Nigeria became independent.'}],
    });
    expect(metaStore.get('migrated-from-prototype-v1')).toBe(true);

    // Second run is a no-op
    await migrateFromPrototype(mockDb);
    expect(filesPut).toHaveLength(1);
  });
});
