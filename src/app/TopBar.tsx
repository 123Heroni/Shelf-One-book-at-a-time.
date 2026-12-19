import {Flame, Plus, Search, Settings} from 'lucide-react';
import {motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {NavLink, useLocation, useNavigate} from 'react-router-dom';
import {calculateStreak, dayKey, secondsOn} from '../lib/habit';
import {useShelfStore} from '../store/useShelfStore';
import {IconButton} from '../ui';
import {PWAInstallButton} from './PWAInstallButton';
import styles from './TopBar.module.css';

interface TopBarProps {
  onOpenSearch: () => void;
  onOpenAdd: () => void;
  onOpenStreak: () => void;
  onOpenSettings: () => void;
}

const NAV_TABS = [
  {to: '/today', label: 'Today'},
  {to: '/discover', label: 'Discover'},
  {to: '/library', label: 'Library'},
] as const;

export function TopBar({onOpenSearch, onOpenAdd, onOpenStreak, onOpenSettings}: TopBarProps) {
  const habit = useShelfStore((s) => s.habit);
  const profile = useShelfStore((s) => s.profile);
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const streakDays = calculateStreak(habit);
  const todayMinutes = Math.floor(secondsOn(habit.days, dayKey()) / 60);

  return (
    <header className={[styles.bar, scrolled ? styles.scrolled : ''].filter(Boolean).join(' ')}>
      <div className={styles.inner}>
        <button
          type="button"
          className={styles.brand}
          id="home"
          aria-label="Shelf home"
          onClick={() => navigate('/today')}
        >
          <span className={styles.brandMark} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>Shelf</span>
        </button>

        <nav className={styles.tabs} aria-label="Sections">
          {NAV_TABS.map((tab) => {
            const active =
              tab.to === '/discover'
                ? location.pathname.startsWith('/discover')
                : tab.to === '/library'
                  ? location.pathname.startsWith('/library') || location.pathname.startsWith('/book/')
                  : location.pathname === tab.to || (tab.to === '/today' && location.pathname === '/');
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={[styles.tabLink, active ? styles.tabLinkActive : '']
                  .filter(Boolean)
                  .join(' ')}
              >
                {active && (
                  <motion.span
                    layoutId="topbar-tab-pill"
                    className={styles.tabIndicator}
                    transition={{type: 'spring', duration: 0.28, bounce: 0.12}}
                  />
                )}
                <span className={styles.tabLabel}>{tab.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className={styles.right}>
          <PWAInstallButton />

          <button
            type="button"
            id="streak-pill"
            onClick={onOpenStreak}
            className={[styles.streakBtn, streakDays > 0 ? styles.streakActive : '']
              .filter(Boolean)
              .join(' ')}
            aria-label={
              streakDays > 0
                ? `${streakDays}-day reading streak, open goal settings`
                : `${todayMinutes} of ${habit.goal} minutes today, open goal settings`
            }
          >
            <Flame size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{streakDays > 0 ? `${streakDays}d` : `${todayMinutes}/${habit.goal}m`}</span>
          </button>

          <IconButton
            variant="secondary"
            aria-label="Search books and library (Cmd+K)"
            title="Search (Cmd+K)"
            onClick={onOpenSearch}
          >
            <Search size={20} strokeWidth={1.75} />
          </IconButton>

          <IconButton
            variant="secondary"
            className={styles.desktopOnly}
            aria-label="Add files to library"
            title="Add files"
            onClick={onOpenAdd}
          >
            <Plus size={20} strokeWidth={1.75} />
          </IconButton>

          <IconButton
            variant="secondary"
            id="settings-open"
            aria-label="Profile and backup settings"
            title="Profile & backup"
            onClick={onOpenSettings}
          >
            {profile?.avatarEmoji ? (
              <span aria-hidden="true" style={{fontSize: '18px', lineHeight: 1}}>
                {profile.avatarEmoji}
              </span>
            ) : (
              <Settings size={18} strokeWidth={1.75} />
            )}
          </IconButton>
        </div>
      </div>
    </header>
  );
}
