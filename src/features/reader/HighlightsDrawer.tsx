import {Highlighter, MessageSquare, NotebookPen, Trash2} from 'lucide-react';
import {HighlightRecord} from '../../db/schema';
import {HIGHLIGHT_COLORS} from '../../lib/annotations';
import {Button, Sheet} from '../../ui';
import styles from './ReaderPage.module.css';

interface HighlightsDrawerProps {
  open: boolean;
  highlights: HighlightRecord[];
  chapterNames: string[];
  ripplesByThread?: ReadonlyMap<string, number>;
  linksByThread?: ReadonlyMap<string, number>;
  onJump: (highlight: HighlightRecord) => void;
  onDelete: (id: string) => void;
  onOpenNotebook: () => void;
  onClose: () => void;
}

export function HighlightsDrawer({
  open,
  highlights,
  chapterNames,
  ripplesByThread,
  linksByThread,
  onJump,
  onDelete,
  onOpenNotebook,
  onClose,
}: HighlightsDrawerProps) {
  const sorted = [...highlights]
    .filter((h) => !h.deletedAt)
    .sort((a, b) => {
      if (a.chapter !== b.chapter) return a.chapter - b.chapter;
      if (a.blockIndex !== b.blockIndex) return a.blockIndex - b.blockIndex;
      return a.offset - b.offset;
    });

  const groups = new Map<number, HighlightRecord[]>();
  for (const h of sorted) {
    const arr = groups.get(h.chapter) || [];
    arr.push(h);
    groups.set(h.chapter, arr);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Highlights & ripples"
      id="highlights-drawer"
      desktopMode="drawer"
    >
      <div className={styles.drawerStack}>
        <div className={styles.drawerTopActions}>
          <span className="type-small" style={{color: 'var(--muted)'}}>
            {sorted.length} {sorted.length === 1 ? 'thread' : 'threads'} in this book
          </span>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<NotebookPen size={15} strokeWidth={1.75} />}
            onClick={() => {
              onClose();
              onOpenNotebook();
            }}
          >
            Open notebook
          </Button>
        </div>

        {sorted.length === 0 ? (
          <div className={styles.drawerEmpty}>
            <Highlighter size={24} strokeWidth={1.75} />
            <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
              Select any sentence while reading to highlight it or leave a note.
            </p>
          </div>
        ) : (
          <div className={styles.drawerGroups}>
            {[...groups.entries()].map(([chapIdx, items]) => (
              <section key={chapIdx} className={styles.drawerGroup}>
                <h3 className={styles.drawerGroupTitle}>
                  {chapterNames[chapIdx] || `Section ${chapIdx + 1}`}
                </h3>
                <div className={styles.drawerItems}>
                  {items.map((h) => {
                    const colorHex =
                      HIGHLIGHT_COLORS.find((c) => c.id === h.color)?.hex || '#d7eea2';
                    const rCount = ripplesByThread?.get(h.id) ?? (h.note ? 1 : 0);
                    const lCount = linksByThread?.get(h.id) ?? 0;
                    return (
                      <article key={h.id} className={styles.drawerItem}>
                        <button
                          type="button"
                          className={styles.drawerJumpBtn}
                          onClick={() => {
                            onJump(h);
                            onClose();
                          }}
                        >
                          <div className={styles.drawerQuoteRow}>
                            <span
                              className={styles.drawerColorBar}
                              style={{
                                backgroundColor: h.hasHighlight ? colorHex : 'var(--accent)',
                              }}
                              aria-hidden="true"
                            />
                            <p className={styles.drawerQuote}>
                              &ldquo;{h.quote.trim()}&rdquo;
                            </p>
                          </div>
                          {h.note && (
                            <p className={styles.drawerNote}>
                              <MessageSquare size={12} strokeWidth={1.75} aria-hidden="true" />
                              <span>{h.note}</span>
                            </p>
                          )}
                          {(rCount > 0 || lCount > 0) && (
                            <div className={styles.drawerMetaRow}>
                              {rCount > 0 && (
                                <span className={styles.rippleCountTag}>
                                  {rCount} {rCount === 1 ? 'ripple' : 'ripples'}
                                </span>
                              )}
                              {lCount > 0 && (
                                <span className={styles.chapterChip}>
                                  {lCount} {lCount === 1 ? 'link' : 'links'}
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                        <button
                          type="button"
                          className={styles.drawerDeleteBtn}
                          aria-label="Delete highlight"
                          onClick={() => onDelete(h.id)}
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
