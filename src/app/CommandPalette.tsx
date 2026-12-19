import {BookOpen, Compass, FileText, Search, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {CATALOG, CatalogBook, readTime} from '../data/catalog';
import {ShelfFileRecord} from '../db/schema';
import {useShelfStore} from '../store/useShelfStore';
import {IconButton} from '../ui';
import styles from './CommandPalette.module.css';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

type SearchEntry =
  | {type: 'library'; item: ShelfFileRecord}
  | {type: 'catalog'; book: CatalogBook};

export function CommandPalette({open, onClose}: CommandPaletteProps) {
  const files = useShelfStore((s) => s.files);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const {libraryHits, catalogHits, flat} = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allFiles = Object.values(files).sort((a, b) => (b.lastRead || b.added) - (a.lastRead || a.added));
    const lib = (
      q
        ? allFiles.filter(
            (f) =>
              f.title.toLowerCase().includes(q) ||
              (f.author || '').toLowerCase().includes(q) ||
              f.kind.toLowerCase().includes(q),
          )
        : allFiles
    ).slice(0, 5);

    const cat = (
      q
        ? CATALOG.filter((b) =>
            `${b.title} ${b.author} ${b.hook}`.toLowerCase().includes(q),
          )
        : CATALOG.slice(0, 6)
    ).slice(0, 6);

    const combined: SearchEntry[] = [
      ...lib.map((item): SearchEntry => ({type: 'library', item})),
      ...cat.map((book): SearchEntry => ({type: 'catalog', book})),
    ];

    return {libraryHits: lib, catalogHits: cat, flat: combined};
  }, [files, query]);

  const activateEntry = (entry: SearchEntry) => {
    onClose();
    if (entry.type === 'library') {
      navigate(`/read/${encodeURIComponent(entry.item.id)}`);
    } else {
      openBookSheet(entry.book);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((i) => (flat.length ? (i + 1) % flat.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
      } else if (event.key === 'Enter' && flat[selectedIndex]) {
        event.preventDefault();
        activateEntry(flat[selectedIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (typeof document === 'undefined') return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={styles.backdrop}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14}}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search library and free books"
            className={styles.dialog}
            initial={{opacity: 0, scale: 0.96, y: -8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: -6}}
            transition={{duration: 0.16, ease: 'easeOut'}}
          >
            <div className={styles.inputRow}>
              <Search size={20} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                className={styles.input}
                placeholder="Search your library or free public-domain books..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
              />
              <span className={styles.kbd}>ESC</span>
              <IconButton variant="ghost" aria-label="Close search" onClick={onClose}>
                <X size={20} strokeWidth={1.75} />
              </IconButton>
            </div>

            <div className={styles.results}>
              {flat.length === 0 && (
                <div className={styles.empty}>No matches in your library or catalog.</div>
              )}

              {libraryHits.length > 0 && (
                <>
                  <div className={styles.groupLabel}>Your Library</div>
                  {libraryHits.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      className={[
                        styles.resultItem,
                        selectedIndex === idx ? styles.resultItemActive : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => activateEntry({type: 'library', item})}
                    >
                      <span className={styles.resultMain}>
                        {item.kind === 'Books' ? (
                          <BookOpen size={18} strokeWidth={1.75} className={styles.resultIcon} aria-hidden="true" />
                        ) : (
                          <FileText size={18} strokeWidth={1.75} className={styles.resultIcon} aria-hidden="true" />
                        )}
                        <span className={styles.resultText}>
                          <span className={styles.resultTitle}>{item.title}</span>
                          <span className={styles.resultSub}>{item.author || item.kind}</span>
                        </span>
                      </span>
                      <span className={styles.resultMeta}>
                        {item.progress ? `${item.progress}%` : 'Open'}
                      </span>
                    </button>
                  ))}
                </>
              )}

              {catalogHits.length > 0 && (
                <>
                  <div className={styles.groupLabel}>Discover Catalog</div>
                  {catalogHits.map((book, idx) => {
                    const flatIdx = libraryHits.length + idx;
                    return (
                      <button
                        key={book.path}
                        type="button"
                        className={[
                          styles.resultItem,
                          selectedIndex === flatIdx ? styles.resultItemActive : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={() => activateEntry({type: 'catalog', book})}
                      >
                        <span className={styles.resultMain}>
                          <Compass size={18} strokeWidth={1.75} className={styles.resultIcon} aria-hidden="true" />
                          <span className={styles.resultText}>
                            <span className={styles.resultTitle}>{book.title}</span>
                            <span className={styles.resultSub}>{book.author}</span>
                          </span>
                        </span>
                        <span className={styles.resultMeta}>{readTime(book.words)}</span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
