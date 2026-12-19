import {Trash2} from 'lucide-react';
import {BookmarkRecord} from '../../db/schema';
import {Button, IconButton, Sheet} from '../../ui';
import styles from './ReaderPage.module.css';

interface BookmarksDialogProps {
  open: boolean;
  bookmarks: BookmarkRecord[];
  onJump: (mark: BookmarkRecord) => void;
  onRemove: (mark: BookmarkRecord) => void;
  onClose: () => void;
}

export function BookmarksDialog({
  open,
  bookmarks,
  onJump,
  onRemove,
  onClose,
}: BookmarksDialogProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Bookmarks"
      titleId="bookmark-heading"
      id="bookmark-dialog"
      desktopMode="modal"
    >
      <div className={styles.bookmarkList} id="bookmark-list">
        {!bookmarks.length ? (
          <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
            No bookmarks in this book yet.
          </p>
        ) : (
          bookmarks.map((mark, idx) => (
            <div key={`${mark.chapter}-${mark.position.block}-${idx}`} className={styles.bookmarkRow}>
              <button
                type="button"
                className={styles.bookmarkJump}
                onClick={() => {
                  onClose();
                  onJump(mark);
                }}
              >
                <div>{mark.label}</div>
                <small>{mark.section}</small>
              </button>
              <IconButton
                variant="ghost"
                aria-label={`Remove bookmark for ${mark.label}`}
                onClick={() => onRemove(mark)}
              >
                <Trash2 size={18} strokeWidth={1.75} />
              </IconButton>
            </div>
          ))
        )}
      </div>

      <div style={{marginTop: '16px'}}>
        <Button variant="secondary" fullWidth id="bookmark-close" onClick={onClose}>
          Close
        </Button>
      </div>
    </Sheet>
  );
}
