import {BookOpen, Compass, Library, Plus, Sun} from 'lucide-react';
import {NavLink, useLocation, useNavigate} from 'react-router-dom';
import {useShelfStore} from '../store/useShelfStore';
import styles from './BottomTabBar.module.css';

interface BottomTabBarProps {
  onOpenAdd: () => void;
}

export function BottomTabBar({onOpenAdd}: BottomTabBarProps) {
  const files = useShelfStore((s) => s.files);
  const location = useLocation();
  const navigate = useNavigate();

  const mostRecentBook = Object.values(files)
    .filter((item) => item.lastRead)
    .sort((a, b) => (b.lastRead || 0) - (a.lastRead || 0))[0];

  const isToday = location.pathname === '/today' || location.pathname === '/';
  const isDiscover = location.pathname.startsWith('/discover');
  const isLibrary = location.pathname === '/library';

  return (
    <nav className={styles.bar} aria-label="Primary mobile navigation">
      <NavLink
        to="/today"
        aria-current={isToday ? 'page' : undefined}
        className={[styles.item, isToday ? styles.itemActive : ''].filter(Boolean).join(' ')}
      >
        <Sun size={20} strokeWidth={1.75} aria-hidden="true" />
        <span>Today</span>
      </NavLink>

      <NavLink
        to="/discover"
        aria-current={isDiscover ? 'page' : undefined}
        className={[styles.item, isDiscover ? styles.itemActive : ''].filter(Boolean).join(' ')}
      >
        <Compass size={20} strokeWidth={1.75} aria-hidden="true" />
        <span>Discover</span>
      </NavLink>

      <NavLink
        to="/library"
        aria-current={isLibrary ? 'page' : undefined}
        className={[styles.item, isLibrary ? styles.itemActive : ''].filter(Boolean).join(' ')}
      >
        <Library size={20} strokeWidth={1.75} aria-hidden="true" />
        <span>Library</span>
      </NavLink>

      {mostRecentBook ? (
        <button
          type="button"
          className={[styles.item, styles.itemAction].join(' ')}
          onClick={() => navigate(`/read/${encodeURIComponent(mostRecentBook.id)}`)}
          aria-label={`Continue reading ${mostRecentBook.title}`}
        >
          <BookOpen size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Continue</span>
        </button>
      ) : (
        <button
          type="button"
          className={[styles.item, styles.itemAction].join(' ')}
          onClick={onOpenAdd}
          aria-label="Add files to library"
        >
          <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Add</span>
        </button>
      )}
    </nav>
  );
}
