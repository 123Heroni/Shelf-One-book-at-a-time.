import {motion} from 'motion/react';
import {bookFileName, CatalogBook, coverSrc, readTime} from '../../data/catalog';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover} from '../../ui';
import styles from './BookCard.module.css';

interface BookCardProps {
  entry: CatalogBook;
}

export function BookCard({entry}: BookCardProps) {
  const files = useShelfStore((s) => s.files);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const fileName = bookFileName(entry);
  const isOwned = Object.values(files).some((item) => item.file.name === fileName);

  return (
    <motion.button
      type="button"
      className={styles.cardBtn}
      whileTap={{scale: 0.98}}
      transition={{duration: 0.12}}
      onClick={() => openBookSheet(entry)}
    >
      <div className={styles.coverWrap}>
        <BookCover
          src={coverSrc(entry)}
          title={entry.title}
          author={entry.author}
          readTimeBadge={readTime(entry.words)}
          owned={isOwned}
        />
      </div>
      <span className={styles.title}>{entry.title}</span>
      <span className={styles.author}>{entry.author}</span>
    </motion.button>
  );
}
