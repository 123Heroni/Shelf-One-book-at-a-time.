import {Check} from 'lucide-react';
import {useEffect, useState} from 'react';
import styles from './BookCover.module.css';
import {Pill} from './Pill';
import {SkeletonBox} from './Skeleton';

export interface BookCoverProps {
  src?: string | null;
  title: string;
  author?: string;
  readTimeBadge?: string;
  owned?: boolean;
  className?: string;
}

export function BookCover({
  src,
  title,
  author,
  readTimeBadge,
  owned = false,
  className = '',
}: BookCoverProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setLoaded(false);
    setFailed(!src);
  }, [src]);

  return (
    <div className={[styles.frame, className].filter(Boolean).join(' ')}>
      {!loaded && !failed && <SkeletonBox className={styles.skeletonFill} />}

      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className={[styles.img, loaded ? styles.imgLoaded : ''].filter(Boolean).join(' ')}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className={[styles.fallback, readTimeBadge ? styles.fallbackWithBadge : '']
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
        >
          <span className={styles.fallbackTitle}>{title}</span>
          {author && <span className={styles.fallbackAuthor}>{author}</span>}
        </div>
      )}

      {owned && (
        <span className={styles.ownedBadge} title="In your library" aria-label="In your library">
          <Check size={14} strokeWidth={2.5} />
        </span>
      )}

      {readTimeBadge && (
        <Pill tone="overlay" className={styles.badgeBottom}>
          {readTimeBadge}
        </Pill>
      )}
    </div>
  );
}
