import {BookOpen, Download, ExternalLink} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {bookFileName, bookPageUrl, coverSrc, readTime, SHELVES} from '../../data/catalog';
import {downloadStandardEbook} from '../../lib/network';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover, Button, Sheet} from '../../ui';
import styles from './BookSheetDialog.module.css';

export function BookSheetDialog() {
  const sheetBook = useShelfStore((s) => s.sheetBook);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const files = useShelfStore((s) => s.files);
  const importFiles = useShelfStore((s) => s.importFiles);
  const navigate = useNavigate();

  const [downloading, setDownloading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [failedLink, setFailedLink] = useState(false);

  useEffect(() => {
    if (sheetBook) {
      setDownloading(false);
      setStatusText('');
      setFailedLink(false);
    }
  }, [sheetBook]);

  const targetFileName = sheetBook ? bookFileName(sheetBook) : '';
  const existing = sheetBook
    ? Object.values(files).find((item) => item.file.name === targetFileName)
    : undefined;
  const shelf = sheetBook ? SHELVES.find((s) => s.id === sheetBook.shelf) : undefined;

  const handleGetOrRead = async () => {
    if (!sheetBook) return;
    if (existing) {
      openBookSheet(null);
      navigate(`/read/${encodeURIComponent(existing.id)}`);
      return;
    }

    setDownloading(true);
    setFailedLink(false);
    setStatusText('Downloading book...');

    try {
      const file = await downloadStandardEbook(sheetBook);
      setStatusText('Got it. Opening...');
      openBookSheet(null);
      const id = await importFiles([file], {
        catalogPath: sheetBook.path,
        shelf: sheetBook.shelf,
      });
      if (id) {
        navigate(`/read/${encodeURIComponent(id)}`);
      }
    } catch {
      setDownloading(false);
      setStatusText('');
      setFailedLink(true);
    }
  };

  return (
    <Sheet
      open={Boolean(sheetBook)}
      onClose={() => openBookSheet(null)}
      title={sheetBook?.title || 'Book details'}
      titleId="sheet-title"
      desktopMode="drawer"
    >
      {sheetBook && (
        <div className={styles.sheetContent}>
          <div className={styles.topRow}>
            <div className={styles.coverSlot}>
              <BookCover
                src={coverSrc(sheetBook)}
                title={sheetBook.title}
                author={sheetBook.author}
                owned={Boolean(existing)}
              />
            </div>

            <div className={styles.headingBlock}>
              <p className={styles.author}>{sheetBook.author}</p>
              <p className={styles.metaLine}>
                {readTime(sheetBook.words)} · {sheetBook.words.toLocaleString()} words
                {shelf ? ` · ${shelf.title}` : ''}
              </p>
            </div>
          </div>

          <p className={styles.hook}>{sheetBook.hook}</p>

          <div className={styles.actions}>
            <Button
              variant="primary"
              size="lg"
              fullWidth
              disabled={downloading}
              leftIcon={
                existing ? (
                  <BookOpen size={20} strokeWidth={1.75} />
                ) : (
                  <Download size={20} strokeWidth={1.75} />
                )
              }
              onClick={() => void handleGetOrRead()}
            >
              {existing ? 'Read now' : downloading ? 'Downloading...' : 'Get it free'}
            </Button>

            <Button
              variant="ghost"
              fullWidth
              onClick={() => window.open(bookPageUrl(sheetBook), '_blank', 'noopener,noreferrer')}
              rightIcon={<ExternalLink size={16} strokeWidth={1.75} />}
            >
              View on Standard Ebooks
            </Button>

            <Button variant="ghost" fullWidth onClick={() => openBookSheet(null)}>
              Close
            </Button>
          </div>

          {(failedLink || statusText) && (
            <p className={styles.status} role="status">
              {failedLink ? (
                <>
                  Download did not work (check your connection).{' '}
                  <a href={bookPageUrl(sheetBook)} target="_blank" rel="noopener noreferrer">
                    Open on Standard Ebooks
                  </a>{' '}
                  and drag the file into Shelf.
                </>
              ) : (
                statusText
              )}
            </p>
          )}

          <p className={styles.note}>
            Free and legal: public domain, from Standard Ebooks. Saved to your device and readable offline.
          </p>
        </div>
      )}
    </Sheet>
  );
}
