import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useRef, useState} from 'react';
import {Outlet, useLocation, useNavigate} from 'react-router-dom';
import {BookSheetDialog} from '../features/discover/BookSheetDialog';
import {useShelfStore} from '../store/useShelfStore';
import {BottomTabBar} from './BottomTabBar';
import {CommandPalette} from './CommandPalette';
import styles from './Layout.module.css';
import {OfflineIndicator} from './OfflineIndicator';
import {OnboardingSheet} from './OnboardingSheet';
import {SettingsSheet} from './SettingsSheet';
import {StreakGoalSheet} from './StreakGoalSheet';
import {TopBar} from './TopBar';

export function Layout() {
  const celebrateMessage = useShelfStore((s) => s.celebrateMessage);
  const importFiles = useShelfStore((s) => s.importFiles);
  const streakSheetOpen = useShelfStore((s) => s.streakSheetOpen);
  const setStreakSheetOpen = useShelfStore((s) => s.setStreakSheetOpen);
  const settingsSheetOpen = useShelfStore((s) => s.settingsSheetOpen);
  const setSettingsSheetOpen = useShelfStore((s) => s.setSettingsSheetOpen);

  const [searchOpen, setSearchOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const pickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onOpenPicker = () => pickerRef.current?.click();
    window.addEventListener('shelf:open-picker', onOpenPicker);
    return () => window.removeEventListener('shelf:open-picker', onOpenPicker);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes('Files')) return;
      event.preventDefault();
      const target =
        document.getElementById('paper') ||
        document.querySelector('[data-drop-zone="library"]') ||
        document.querySelector('main');
      target?.classList.add('drag');
    };

    const onDragLeave = (event: DragEvent) => {
      if (!event.relatedTarget) {
        document.querySelectorAll('.drag').forEach((node) => node.classList.remove('drag'));
      }
    };

    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      document.querySelectorAll('.drag').forEach((node) => node.classList.remove('drag'));
      const dropped = Array.from(event.dataTransfer?.files || []);
      if (dropped.length) {
        void importFiles(dropped).then((singleId) => {
          if (singleId) {
            navigate(`/read/${encodeURIComponent(singleId)}`);
          }
        });
      }
    };

    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importFiles, navigate]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (selected.length) {
      void importFiles(selected).then((singleId) => {
        if (singleId) {
          navigate(`/read/${encodeURIComponent(singleId)}`);
        }
      });
    }
  };

  const isReaderRoute = location.pathname.startsWith('/read/');

  return (
    <>
      {!isReaderRoute && (
        <TopBar
          onOpenSearch={() => setSearchOpen(true)}
          onOpenAdd={() => pickerRef.current?.click()}
          onOpenStreak={() => setStreakSheetOpen(true)}
          onOpenSettings={() => setSettingsSheetOpen(true)}
        />
      )}

      <input
        ref={pickerRef}
        type="file"
        id="picker"
        multiple
        hidden
        onChange={handleFileChange}
      />

      <Outlet />

      {!isReaderRoute && <BottomTabBar onOpenAdd={() => pickerRef.current?.click()} />}

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <StreakGoalSheet open={streakSheetOpen} onClose={() => setStreakSheetOpen(false)} />
      <SettingsSheet open={settingsSheetOpen} onClose={() => setSettingsSheetOpen(false)} />
      <OnboardingSheet />
      <BookSheetDialog />
      <OfflineIndicator />

      <AnimatePresence>
        {celebrateMessage && (
          <motion.p
            className={styles.celebrate}
            id="celebrate"
            role="status"
            initial={{opacity: 0, y: -16, scale: 0.92}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: -12, scale: 0.95}}
            transition={{type: 'spring', duration: 0.35, bounce: 0.2}}
          >
            {celebrateMessage}
          </motion.p>
        )}
      </AnimatePresence>
    </>
  );
}
