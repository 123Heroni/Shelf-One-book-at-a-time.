import {useRef} from 'react';
import styles from './ChipRow.module.css';

export interface ChipItem {
  id: string;
  label: string;
}

export interface ChipRowProps {
  items: ChipItem[];
  activeId: string;
  onChange: (id: string) => void;
  sticky?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function ChipRow({
  items,
  activeId,
  onChange,
  sticky = false,
  ariaLabel = 'Filter options',
  className = '',
}: ChipRowProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const handleSelect = (id: string, target: HTMLButtonElement) => {
    onChange(id);
    target.scrollIntoView({behavior: 'smooth', inline: 'center', block: 'nearest'});
  };

  return (
    <div className={[styles.wrap, sticky ? styles.sticky : '', className].filter(Boolean).join(' ')}>
      <div
        ref={trackRef}
        className={styles.track}
        role="tablist"
        aria-label={ariaLabel}
      >
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={[styles.chip, active ? styles.chipActive : ''].filter(Boolean).join(' ')}
              onClick={(e) => handleSelect(item.id, e.currentTarget)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
