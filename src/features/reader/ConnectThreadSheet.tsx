import {Link2, Search} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {ThreadRecord} from '../../db/schema';
import {Sheet} from '../../ui';
import styles from './ReaderPage.module.css';

const RELATION_PRESETS = ['builds on', 'contradicts', 'example of', 'echoes'];

interface ConnectThreadSheetProps {
  open: boolean;
  sourceThread: ThreadRecord | null;
  threads: ThreadRecord[];
  onConnect: (fromThreadId: string, toThreadId: string, label?: string) => Promise<void>;
  onClose: () => void;
}

export function ConnectThreadSheet({
  open,
  sourceThread,
  threads,
  onConnect,
  onClose,
}: ConnectThreadSheetProps) {
  const [label, setLabel] = useState('builds on');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setLabel('builds on');
      setSearch('');
      setSaving(false);
    }
  }, [open, sourceThread?.id]);

  const candidates = useMemo(() => {
    if (!sourceThread) return [];
    const q = search.trim().toLowerCase();
    return threads
      .filter((t) => !t.deletedAt && t.id !== sourceThread.id)
      .filter((t) => !q || t.anchor.quote.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [sourceThread, threads, search]);

  const handleLink = async (targetId: string) => {
    if (!sourceThread || saving) return;
    setSaving(true);
    try {
      await onConnect(sourceThread.id, targetId, label.trim() || undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open && Boolean(sourceThread)}
      onClose={onClose}
      title="Connect statement"
      id="connect-thread-sheet"
      desktopMode="modal"
    >
      {sourceThread && (
        <div className={styles.drawerStack}>
          <blockquote className={styles.quotePreviewBox}>
            &ldquo;{sourceThread.anchor.quote.trim()}&rdquo;
          </blockquote>

          <div className={styles.fieldLabel}>
            <span>Relationship label (optional)</span>
            <input
              id="connect-relation-input"
              type="text"
              className="input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. builds on, contradicts, example of"
            />
            <div className={styles.presetRow}>
              {RELATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={[
                    styles.presetBtn,
                    label === preset ? styles.presetBtnActive : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setLabel(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.rippleSearchWrap}>
            <Search size={14} strokeWidth={1.75} aria-hidden="true" />
            <input
              type="search"
              className={styles.rippleSearchInput}
              placeholder="Find a statement to link..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {candidates.length === 0 ? (
            <div className={styles.drawerEmpty}>
              <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
                No other statements in this book yet. Highlight another passage first, then connect them.
              </p>
            </div>
          ) : (
            <div className={styles.connectList}>
              {candidates.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  className={styles.rippleThreadChoice}
                  disabled={saving}
                  onClick={() => void handleLink(target.id)}
                >
                  <div className={styles.rippleChoiceTop}>
                    <span className={styles.chapterChip}>
                      {target.anchor.chapterLabel || `Chapter ${target.anchor.chapter + 1}`}
                    </span>
                    <span className={styles.connectActionTag}>
                      <Link2 size={12} strokeWidth={1.75} /> Connect
                    </span>
                  </div>
                  <p className={styles.drawerQuote}>&ldquo;{target.anchor.quote.trim()}&rdquo;</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
