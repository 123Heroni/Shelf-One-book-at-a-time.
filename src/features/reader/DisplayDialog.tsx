import {Minus, Plus, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {DisplaySettings, FontName, SpacingName, ThemeName, WidthName} from '../../db/schema';
import {Button, IconButton, Popover, Sheet} from '../../ui';
import styles from './ReaderPage.module.css';

interface DisplayDialogProps {
  open: boolean;
  settings: DisplaySettings;
  onUpdate: (patch: Partial<DisplaySettings>) => void;
  onClose: () => void;
}

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return desktop;
}

const THEMES: ReadonlyArray<{value: ThemeName; label: string}> = [
  {value: 'dark', label: 'Dark'},
  {value: 'sepia', label: 'Sepia'},
  {value: 'light', label: 'Light'},
];

const FONTS: ReadonlyArray<{value: FontName; label: string}> = [
  {value: 'serif', label: 'Serif'},
  {value: 'sans', label: 'Sans'},
  {value: 'mono', label: 'Mono'},
];

const SPACINGS: ReadonlyArray<{value: SpacingName; label: string}> = [
  {value: 'compact', label: 'Compact'},
  {value: 'normal', label: 'Normal'},
  {value: 'relaxed', label: 'Relaxed'},
];

const WIDTHS: ReadonlyArray<{value: WidthName; label: string}> = [
  {value: 'narrow', label: 'Narrow'},
  {value: 'normal', label: 'Normal'},
  {value: 'wide', label: 'Wide'},
];

export function DisplayDialog({open, settings, onUpdate, onClose}: DisplayDialogProps) {
  const isDesktop = useIsDesktop();

  const body = (
    <div className={styles.settingsStack}>
      <div className={styles.settingGroup}>
        <span className={styles.settingLabel}>Theme</span>
        <div className={styles.segmented} role="group" aria-label="Theme">
          {THEMES.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={settings.theme === opt.value}
              className={[styles.segBtn, settings.theme === opt.value ? styles.segBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => onUpdate({theme: opt.value})}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.settingGroup}>
        <span className={styles.settingLabel}>Font</span>
        <div className={styles.segmented} role="group" aria-label="Font">
          {FONTS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={settings.font === opt.value}
              className={[styles.segBtn, settings.font === opt.value ? styles.segBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => onUpdate({font: opt.value})}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.settingGroup}>
        <span className={styles.settingLabel}>Text size</span>
        <div className={styles.sizeRow}>
          <IconButton
            variant="ghost"
            id="set-smaller"
            aria-label="Decrease text size"
            disabled={settings.size <= 14}
            onClick={() => onUpdate({size: Math.max(14, settings.size - 2)})}
          >
            <Minus size={18} strokeWidth={1.75} />
          </IconButton>
          <output id="set-size" className={styles.sizeOutput}>
            {settings.size}px
          </output>
          <IconButton
            variant="ghost"
            id="set-larger"
            aria-label="Increase text size"
            disabled={settings.size >= 36}
            onClick={() => onUpdate({size: Math.min(36, settings.size + 2)})}
          >
            <Plus size={18} strokeWidth={1.75} />
          </IconButton>
        </div>
      </div>

      <div className={styles.settingGroup}>
        <span className={styles.settingLabel}>Line spacing</span>
        <div className={styles.segmented} role="group" aria-label="Line spacing">
          {SPACINGS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={settings.spacing === opt.value}
              className={[styles.segBtn, settings.spacing === opt.value ? styles.segBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => onUpdate({spacing: opt.value})}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.settingGroup}>
        <span className={styles.settingLabel}>Page width</span>
        <div className={styles.segmented} role="group" aria-label="Page width">
          {WIDTHS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={settings.width === opt.value}
              className={[styles.segBtn, settings.width === opt.value ? styles.segBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => onUpdate({width: opt.value})}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.previewBox}>
        Reading feels calm when every line has room to breathe.
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <Popover
        open={open}
        onClose={onClose}
        arrow="top"
        id="display-dialog"
        className={styles.displayPopover}
        ariaLabel="Display settings"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '12px',
          }}
        >
          <span className="type-h3" id="display-heading">
            Display
          </span>
          <Button
            variant="ghost"
            id="display-close"
            onClick={onClose}
            leftIcon={<X size={16} strokeWidth={1.75} />}
          >
            Done
          </Button>
        </div>
        {body}
      </Popover>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="Display" titleId="display-heading" id="display-dialog">
      {body}
      <div style={{marginTop: '16px'}}>
        <Button variant="secondary" fullWidth id="display-close" onClick={onClose}>
          Done
        </Button>
      </div>
    </Sheet>
  );
}
