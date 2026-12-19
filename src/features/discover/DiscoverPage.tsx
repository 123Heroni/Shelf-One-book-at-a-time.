import {ArrowRight, BookOpen, Download, Search} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {
  bookFileName,
  CATALOG,
  coverSrc,
  readTime,
  ShelfId,
  SHELVES,
  shelfBooks,
} from '../../data/catalog';
import {dayOfYear} from '../../lib/habit';
import {orderShelvesByInterests} from '../../lib/interests';
import {useShelfStore} from '../../store/useShelfStore';
import {
  BookCover,
  Button,
  Card,
  Carousel,
  ChipRow,
  PageTransition,
  SectionHeader,
} from '../../ui';
import {BookCard} from './BookCard';
import styles from './DiscoverPage.module.css';

export function DiscoverPage() {
  const files = useShelfStore((s) => s.files);
  const profile = useShelfStore((s) => s.profile);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const setLastView = useShelfStore((s) => s.setLastView);
  const navigate = useNavigate();

  const [activeShelf, setActiveShelf] = useState<'all' | ShelfId>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    setLastView('/discover');
  }, [setLastView]);

  const spotlight = CATALOG[dayOfYear() % CATALOG.length];
  const spotlightFileName = bookFileName(spotlight);
  const spotlightOwned = Object.values(files).find((item) => item.file.name === spotlightFileName);

  const trimmed = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmed) return [];
    const words = trimmed.split(/\s+/);
    return CATALOG.filter((entry) => {
      const shelfTitle = SHELVES.find((s) => s.id === entry.shelf)?.title ?? '';
      const haystack = [entry.title, entry.author, entry.hook, shelfTitle].join(' ').toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [trimmed]);

  const orderedShelves = useMemo(
    () => orderShelvesByInterests(SHELVES, profile?.interests || []),
    [profile?.interests],
  );

  const chipItems = useMemo(
    () => [
      {id: 'all', label: 'All shelves'},
      ...orderedShelves.map((s) => ({id: s.id, label: s.title})),
    ],
    [orderedShelves],
  );

  const activeShelfDef =
    activeShelf === 'all' ? null : orderedShelves.find((s) => s.id === activeShelf);

  return (
    <PageTransition>
      <main id="discover" className="container page-stack">
        <header className={styles.headerRow}>
          <div className={styles.headerCopy}>
            <p className="type-caption">Free forever · Public domain</p>
            <h1 className="type-h1">Find your next obsession.</h1>
            <p className={['type-small', styles.subtitle].join(' ')}>
              Hand-picked classics, history and true stories to read offline.
            </p>
          </div>

          <div className={styles.searchWrap}>
            <Search size={18} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
            <input
              className={['input', styles.searchInput].join(' ')}
              id="discover-search"
              type="search"
              placeholder="Search titles, authors, vibes"
              aria-label="Search free books"
              value={query}
              onChange={(e) => {
                setActiveShelf('all');
                setQuery(e.target.value);
              }}
            />
          </div>
        </header>

        {!trimmed && activeShelf === 'all' && (
          <Card surface="hero" padding="spacious" aria-label="Daily Spotlight">
            <div className={styles.spotlightGrid}>
              <div className={styles.spotlightCover}>
                <BookCover
                  src={coverSrc(spotlight)}
                  title={spotlight.title}
                  author={spotlight.author}
                  owned={Boolean(spotlightOwned)}
                />
              </div>
              <div className={styles.spotlightBody}>
                <p className="type-caption">Today's spotlight</p>
                <h2 className="type-h1">{spotlight.title}</h2>
                <p className={styles.spotlightMeta}>
                  {spotlight.author} · {readTime(spotlight.words)}
                </p>
                <p className={['type-body', styles.spotlightHook].join(' ')}>{spotlight.hook}</p>
                <div className={styles.spotlightActions}>
                  <Button
                    variant="primary"
                    size="lg"
                    leftIcon={
                      spotlightOwned ? (
                        <BookOpen size={20} strokeWidth={1.75} />
                      ) : (
                        <Download size={20} strokeWidth={1.75} />
                      )
                    }
                    onClick={() => {
                      if (spotlightOwned) {
                        navigate(`/read/${encodeURIComponent(spotlightOwned.id)}`);
                      } else {
                        openBookSheet(spotlight);
                      }
                    }}
                  >
                    {spotlightOwned ? 'Read now' : 'Get it free'}
                  </Button>
                  <Button variant="ghost" onClick={() => openBookSheet(spotlight)}>
                    About this book
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}

        <ChipRow
          sticky
          items={chipItems}
          activeId={activeShelf}
          ariaLabel="Book shelves"
          onChange={(id) => {
            setActiveShelf(id as 'all' | ShelfId);
            setQuery('');
          }}
        />

        <div id="shelves" className={styles.shelvesStack}>
          {trimmed ? (
            <section>
              <SectionHeader
                title={
                  searchResults.length
                    ? `${searchResults.length} match${searchResults.length === 1 ? '' : 'es'}`
                    : 'Nothing here yet'
                }
              />
              {searchResults.length ? (
                <div className={styles.grid}>
                  {searchResults.map((entry) => (
                    <BookCard key={entry.path} entry={entry} />
                  ))}
                </div>
              ) : (
                <p className={['type-body', styles.emptySearch].join(' ')}>
                  Try a different word, or check Project Gutenberg below and drag the file into Shelf.
                </p>
              )}
            </section>
          ) : activeShelfDef ? (
            <section>
              <SectionHeader
                title={activeShelfDef.title}
                subtitle={activeShelfDef.description}
                action={
                  <Link className={styles.seeAllLink} to={`/discover/${activeShelfDef.id}`}>
                    Full page <ArrowRight size={16} strokeWidth={1.75} />
                  </Link>
                }
              />
              <div className={styles.grid}>
                {shelfBooks(activeShelfDef.id).map((entry) => (
                  <BookCard key={entry.path} entry={entry} />
                ))}
              </div>
            </section>
          ) : (
            orderedShelves.map((shelf) => {
              const books = shelfBooks(shelf.id);
              return (
                <Carousel
                  key={shelf.id}
                  title={shelf.title}
                  subtitle={shelf.description}
                  headerAction={
                    <Link className={styles.seeAllLink} to={`/discover/${shelf.id}`}>
                      See all <ArrowRight size={16} strokeWidth={1.75} />
                    </Link>
                  }
                >
                  {books.map((entry) => (
                    <BookCard key={entry.path} entry={entry} />
                  ))}
                </Carousel>
              );
            })
          )}
        </div>

        <footer className="footer-note">
          <span>
            Books from{' '}
            <a href="https://standardebooks.org" target="_blank" rel="noopener noreferrer">
              Standard Ebooks
            </a>
            , carefully edited public-domain classics. Want more? Try{' '}
            <a href="https://www.gutenberg.org" target="_blank" rel="noopener noreferrer">
              Project Gutenberg
            </a>{' '}
            or{' '}
            <a href="https://www.africanstorybook.org" target="_blank" rel="noopener noreferrer">
              African Storybook
            </a>
            , then drag the file into Shelf.
          </span>
        </footer>
      </main>
    </PageTransition>
  );
}
