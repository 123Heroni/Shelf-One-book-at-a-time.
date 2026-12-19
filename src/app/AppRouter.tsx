import {MotionConfig} from 'motion/react';
import {useEffect} from 'react';
import {BrowserRouter, Navigate, Route, Routes, useLocation} from 'react-router-dom';
import {DesignSystemPage} from '../features/design/DesignSystemPage';
import {DiscoverPage} from '../features/discover/DiscoverPage';
import {ShelfDetailPage} from '../features/discover/ShelfDetailPage';
import {BookDetailPage} from '../features/book/BookDetailPage';
import {BookNotebookPage} from '../features/book/BookNotebookPage';
import {LibraryPage} from '../features/library/LibraryPage';
import {ReaderPage} from '../features/reader/ReaderPage';
import {TodayPage} from '../features/today/TodayPage';
import {useShelfStore} from '../store/useShelfStore';
import {Layout} from './Layout';

function ScrollToTop() {
  const {pathname} = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/read/')) {
      window.scrollTo(0, 0);
    }
  }, [pathname]);
  return null;
}

export function AppRouter() {
  const init = useShelfStore((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Navigate to="/today" replace />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/discover/:shelfId" element={<ShelfDetailPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/book/:id" element={<BookDetailPage />} />
            <Route path="/book/:id/notes" element={<BookNotebookPage />} />
            <Route path="/design" element={<DesignSystemPage />} />
            <Route path="/read/:id" element={<ReaderPage />} />
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
