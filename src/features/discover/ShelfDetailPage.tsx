import {ArrowLeft} from 'lucide-react';
import {useEffect} from 'react';
import {Navigate, useNavigate, useParams} from 'react-router-dom';
import {ShelfId, SHELVES, shelfBooks} from '../../data/catalog';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, PageTransition} from '../../ui';
import {BookCard} from './BookCard';
import styles from './DiscoverPage.module.css';

export function ShelfDetailPage() {
  const {shelfId} = useParams();
  const navigate = useNavigate();
  const setLastView = useShelfStore((s) => s.setLastView);

  useEffect(() => {
    setLastView('/discover');
  }, [setLastView]);

  const shelf = SHELVES.find((s) => s.id === shelfId);
  if (!shelf) {
    return <Navigate to="/discover" replace />;
  }

  const books = shelfBooks(shelf.id as ShelfId);

  return (
    <PageTransition>
      <main className="container page-stack">
        <div className={styles.backBar}>
          <Button
            variant="ghost"
            leftIcon={<ArrowLeft size={18} strokeWidth={1.75} />}
            onClick={() => navigate('/discover')}
          >
            All shelves
          </Button>
        </div>

        <header className={styles.headerCopy}>
          <p className="type-caption">{books.length} free books</p>
          <h1 className="type-h1">{shelf.title}</h1>
          <p className={['type-body', styles.subtitle].join(' ')}>{shelf.description}</p>
        </header>

        <div className={styles.grid}>
          {books.map((entry) => (
            <BookCard key={entry.path} entry={entry} />
          ))}
        </div>
      </main>
    </PageTransition>
  );
}
