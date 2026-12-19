import {ArrowLeft, Check, Search} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {RippleRecord, ThreadRecord} from '../../db/schema';
import {Button, Sheet} from '../../ui';
import styles from './ReaderPage.module.css';

interface RippleBackSheetProps {
  open: boolean;
  threads: ThreadRecord[];
  ripples: RippleRecord[];
  currentChapter: number;
  currentChapterLabel: string;
  initialThreadId?: string | null;
  onAddRipple: (threadId: string, text: string) => Promise<void>;
  onClose: () => void;
}

export function RippleBackSheet({
  open,
  threads,
  ripples,
  currentChapter,
  currentChapterLabel,
  initialThreadId,
  onAddRipple,
  onClose,
}: RippleBackSheetProps) {
  const [search, setSearch] = useState('');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedThreadId(initialThreadId || null);
      setDraft('');
      setSearch('');
      setChapterFilter('all');
    }
  }, [open, initialThreadId]);

  const ripplesByThread = useMemo(() => {
    const map = new Map<string, RippleRecord[]>();
    for (const r of ripples) {
      if (r.deletedAt) continue;
      const arr = map.get(r.threadId) || [];
      arr.push(r);
      map.set(r.threadId, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.createdAt - b.createdAt);
    }
    return map;
  }, [ripples]);

  const chaptersPresent = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of threads) {
      if (t.deletedAt) continue;
      if (!map.has(t.anchor.chapter)) {
        map.set(t.anchor.chapter, t.anchor.chapterLabel || `Chapter ${t.anchor.chapter + 1}`);
      }
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads
      .filter((t) => !t.deletedAt)
      .filter((t) => (chapterFilter === 'all' ? true : t.anchor.chapter === Number(chapterFilter)))
      .filter((t) => {
        if (!q) return true;
        if (t.anchor.quote.toLowerCase().includes(q)) return true;
        const tRipples = ripplesByThread.get(t.id) || [];
        return tRipples.some((r) => r.text.toLowerCase().includes(q));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [threads, chapterFilter, search, ripplesByThread]);

  const activeThread = useMemo(
    () => (selectedThreadId ? threads.find((t) => t.id === selectedThreadId && !t.deletedAt) || null : null),
    [selectedThreadId, threads],
  );

  const activeRipples = activeThread ? ripplesByThread.get(activeThread.id) || [] : [];

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeThread || !draft.trim() || saving) return;
    setSaving(true);
    try {
      await onAddRipple(activeThread.id, draft.trim());
      setDraft('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Ripple back"
      id="ripple-back-sheet"
      desktopMode="drawer"
    >
      {activeThread ? (
        <div className={styles.rippleThreadDetail}>
          <div className={styles.rippleDetailNav}>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft size={14} strokeWidth={1.75} />}
              onClick={() => {
                setSelectedThreadId(null);
                setDraft('');
              }}
            >
              All statements
            </Button>
            <span className={styles.chapterChip}>
              Anchored in {activeThread.anchor.chapterLabel || `Chapter ${activeThread.anchor.chapter + 1}`}
            </span>
          </div>

          <blockquote className={styles.quotePreviewBox}>
            &ldquo;{activeThread.anchor.quote.trim()}&rdquo;
          </blockquote>

          {activeRipples.length > 0 && (
            <div className={styles.rippleTimeline}>
              {activeRipples.map((r) => (
                <div key={r.id} className={styles.rippleItemCard}>
                  <div className={styles.rippleItemMeta}>
                    <span className={styles.rippleChapterTag}>
                      From {r.writtenAtChapterLabel || `Chapter ${r.writtenAtChapter + 1}`}
                    </span>
                    <span className={styles.rippleDateTag}>
                      {new Date(r.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className={styles.rippleItemText}>{r.text}</p>
                </div>
              ))}
            </div>
          )}

          <form className={styles.sheetForm} onSubmit={(e) => void handleSave(e)}>
            <label className={styles.fieldLabel}>
              <span>
                Add ripple from {currentChapterLabel || `Chapter ${currentChapter + 1}`}
              </span>
              <textarea
                id="ripple-composer-input"
                className={styles.noteTextarea}
                rows={4}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="How does this look from where you are reading now?"
                autoFocus
                required
              />
            </label>
            <div className={styles.sheetFormActions}>
              <Button variant="ghost" onClick={onClose}>
                Close
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!draft.trim() || saving}
                leftIcon={<Check size={15} strokeWidth={1.75} />}
              >
                {saving ? 'Saving...' : 'Save ripple'}
              </Button>
            </div>
          </form>
        </div>
      ) : (
        <div className={styles.drawerStack}>
          <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
            Pick an earlier statement to layer a new thought onto it from{' '}
            {currentChapterLabel || `Chapter ${currentChapter + 1}`}.
          </p>

          <div className={styles.rippleFilterRow}>
            <div className={styles.rippleSearchWrap}>
              <Search size={14} strokeWidth={1.75} aria-hidden="true" />
              <input
                id="ripple-back-search"
                type="search"
                className={styles.rippleSearchInput}
                placeholder="Search statements or notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              id="ripple-back-chapter-filter"
              className={styles.rippleChapterSelect}
              aria-label="Filter by chapter"
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
            >
              <option value="all">All chapters</option>
              {chaptersPresent.map(([idx, label]) => (
                <option key={idx} value={String(idx)}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {filteredThreads.length === 0 ? (
            <div className={styles.drawerEmpty}>
              <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
                No statements match yet. Highlight a sentence while reading to start a thread.
              </p>
            </div>
          ) : (
            <div className={styles.drawerItems}>
              {filteredThreads.map((t) => {
                const count = (ripplesByThread.get(t.id) || []).length;
                const latest = (ripplesByThread.get(t.id) || []).slice(-1)[0];
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={styles.rippleThreadChoice}
                    onClick={() => setSelectedThreadId(t.id)}
                  >
                    <div className={styles.rippleChoiceTop}>
                      <span className={styles.chapterChip}>
                        {t.anchor.chapterLabel || `Chapter ${t.anchor.chapter + 1}`}
                      </span>
                      <span className={styles.rippleCountTag}>
                        {count} {count === 1 ? 'ripple' : 'ripples'}
                      </span>
                    </div>
                    <p className={styles.drawerQuote}>&ldquo;{t.anchor.quote.trim()}&rdquo;</p>
                    {latest && (
                      <p className={styles.drawerNote} style={{marginTop: '4px'}}>
                        <span>{latest.text}</span>
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
