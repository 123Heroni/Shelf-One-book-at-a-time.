import {type CSSProperties} from 'react';
import styles from './Skeleton.module.css';

export interface SkeletonBoxProps {
  className?: string;
  style?: CSSProperties;
}

export function SkeletonBox({className = '', style}: SkeletonBoxProps) {
  return <div className={[styles.skeleton, className].filter(Boolean).join(' ')} style={style} aria-hidden="true" />;
}

export function SkeletonShelfRow({count = 6}: {count?: number}) {
  return (
    <div className={styles.row} aria-hidden="true">
      {Array.from({length: count}, (_, i) => (
        <div key={i} className={styles.bookCard}>
          <SkeletonBox className={styles.coverBox} />
          <SkeletonBox className={styles.lineTitle} />
          <SkeletonBox className={styles.lineSub} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonFactRow({count = 3}: {count?: number}) {
  return (
    <div className={styles.factGrid} aria-hidden="true">
      {Array.from({length: count}, (_, i) => (
        <div key={i} className={styles.factCard}>
          <SkeletonBox className={styles.factImg} />
          <div className={styles.factBody}>
            <SkeletonBox style={{height: 20, width: 64, borderRadius: 999}} />
            <SkeletonBox className={styles.lineTitle} style={{width: '94%'}} />
            <SkeletonBox className={styles.lineTitle} style={{width: '78%'}} />
          </div>
        </div>
      ))}
    </div>
  );
}
