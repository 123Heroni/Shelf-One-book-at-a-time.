import {ArrowRight, BookOpen, Download, HelpCircle} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {CATALOG, coverSrc, readTime} from '../../data/catalog';
import {getCoverUrl} from '../../lib/coverCache';
import {ext} from '../../lib/files';
import {dayOfYear} from '../../lib/habit';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover, Button, Card} from '../../ui';
import {ReaderProfile} from '../insights/profileEngine';
import {getJumpBackInPick} from '../insights/recommendations';
import {useReaderProfile} from '../insights/TodayInsights';
import styles from './TodayPage.module.css';

interface ContinueCardProps {
  readerProfile?: ReaderProfile;
}

export function ContinueCard({readerProfile: providedProfile}: ContinueCardProps) {
  const files = useShelfStore((s) => s.files);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const navigate = useNavigate();
  const fallbackProfile = useReaderProfile();
  const readerProfile = providedProfile || fallbackProfile;
  const [showWhy, setShowWhy] = useState(false);

  const pick = useMemo(() => {
    return getJumpBackInPick(files, readerProfile);
  }, [files, readerProfile]);

  const recent = pick?.book;

  if (!recent) {
    const spotlight = CATALOG[dayOfYear() % CATALOG.length];
    return (
      <Card surface="hero" padding="spacious" id="continue" aria-labelledby="continue-label">
        <div className={styles.continueGrid}>
          <div className={styles.continueCover}>
            <BookCover
              src={coverSrc(spotlight)}
              title={spotlight.title}
              author={spotlight.author}
            />
          </div>
          <div className={styles.continueBody}>
            <p id="continue-label" className="type-caption">
              Start with today&apos;s pick
            </p>
            <h2 className="type-h1">{spotlight.title}</h2>
            <p className={styles.continueMeta}>
              {spotlight.author} · {readTime(spotlight.words)}
            </p>
            <p className="type-body" style={{margin: 0}}>
              {spotlight.hook}
            </p>
            <div className={styles.continueAction}>
              <Button
                variant="primary"
                size="lg"
                leftIcon={<Download size={20} strokeWidth={1.75} />}
                onClick={() => openBookSheet(spotlight)}
              >
                Get it free
              </Button>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  const coverSource = getCoverUrl(recent);
  const unit = ext(recent.file.name) === 'cbz' ? 'Page' : 'Section';
  const hasStarted = Number.isInteger(recent.chapter);
  const section = (recent.chapter ?? 0) + 1;
  const sectionLabel = hasStarted
    ? recent.sectionCount
      ? `${unit} ${section} of ${recent.sectionCount}`
      : `${unit} ${section}`
    : 'Ready to start';
  const percent = typeof recent.progress === 'number' ? Math.round(recent.progress * 100) : null;
  const paceSuffix = pick ? `~${pick.minutesToEndOfChapter} min to end of section` : '';
  const progressParts = [
    recent.sectionName && recent.sectionName !== `${unit} ${section}` ? recent.sectionName : null,
    percent !== null ? `${percent}%` : null,
    sectionLabel,
    paceSuffix,
  ].filter(Boolean);
  const progressValue =
    percent ??
    (hasStarted && recent.sectionCount
      ? Math.round((((recent.chapter ?? 0) + (recent.position?.fraction ?? 0)) / recent.sectionCount) * 100)
      : 0);

  return (
    <Card surface="hero" padding="spacious" id="continue" aria-labelledby="continue-label">
      <div className={styles.continueGrid}>
        <div className={styles.continueCover}>
          <BookCover
            src={coverSource}
            title={recent.title}
            author={recent.author}
          />
        </div>
        <div className={styles.continueBody}>
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'}}>
            <p id="continue-label" className="type-caption" style={{margin: 0}}>
              Jump back in
            </p>
            <button
              type="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--line)',
                background: 'transparent',
                color: 'var(--muted)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
              aria-expanded={showWhy}
              onClick={() => setShowWhy((v) => !v)}
            >
              <HelpCircle size={13} strokeWidth={1.75} />
              Why this?
            </button>
          </div>
          <h2 className="type-h1">{recent.title}</h2>
          <p className={styles.continueMeta}>{progressParts.join(' · ')}</p>
            {showWhy && pick && (
            <p className="type-small" style={{margin: 0, color: 'var(--muted)'}}>
              {pick.reason}
            </p>
          )}
        </div>
        <div className={styles.continueBottom}>
          {(percent !== null || recent.sectionCount) && (
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label="Reading progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressValue}
            >
              <div className={styles.progressFill} style={{width: `${Math.min(100, Math.max(0, progressValue))}%`}} />
            </div>
          )}
          <div className={styles.continueAction}>
            <Button
              variant="primary"
              size="lg"
              leftIcon={<BookOpen size={20} strokeWidth={1.75} />}
              rightIcon={<ArrowRight size={18} strokeWidth={1.75} />}
              onClick={() => navigate(`/read/${encodeURIComponent(recent.id)}`)}
            >
              {hasStarted ? 'Resume reading' : 'Start reading'}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
