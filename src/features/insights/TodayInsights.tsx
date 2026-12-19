import {
  ArrowRight,
  Bookmark,
  HelpCircle,
  Quote,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {bookFileName, CATALOG, coverSrc, readTime} from '../../data/catalog';
import {useShelfStore} from '../../store/useShelfStore';
import {BookCover, Button, Card, Carousel, Pill} from '../../ui';
import {deriveReaderProfile, ReaderProfile} from './profileEngine';
import {
  buildFinishedSet,
  buildRecapData,
  getAdaptiveGoalSuggestion,
  getEchoesHighlight,
  getReadingMood,
  getWeeklyFive,
  RecapStoryData,
} from './recommendations';
import {StoryCards} from './StoryCards';
import styles from './TodayInsights.module.css';

export function useReaderProfile(): ReaderProfile {
  const files = useShelfStore((s) => s.files);
  const sessions = useShelfStore((s) => s.sessions);
  const highlights = useShelfStore((s) => s.highlights);
  const threads = useShelfStore((s) => s.threads);
  const ripples = useShelfStore((s) => s.ripples);
  const notebooks = useShelfStore((s) => s.notebooks);
  const words = useShelfStore((s) => s.words);
  const habit = useShelfStore((s) => s.habit);
  const profile = useShelfStore((s) => s.profile);

  return useMemo(
    () =>
      deriveReaderProfile({
        files,
        sessions,
        highlights,
        threads,
        ripples,
        notebooks,
        words,
        habit,
        profile,
      }),
    [files, habit, highlights, notebooks, profile, ripples, sessions, threads, words],
  );
}

export function WhyThisButton({
  reason,
  label = 'Why this?',
}: {
  reason: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.whyToggle}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle size={13} strokeWidth={1.75} aria-hidden="true" />
        <span>{label}</span>
      </button>
      {open && (
        <p className={styles.whyNote} role="note">
          {reason}
        </p>
      )}
    </>
  );
}

export function AdaptiveGoalBanner() {
  const habit = useShelfStore((s) => s.habit);
  const dismissedGoalFor = useShelfStore((s) => s.dismissedGoalFor);
  const setGoal = useShelfStore((s) => s.setGoal);
  const dismissGoalSuggestion = useShelfStore((s) => s.dismissGoalSuggestion);
  const celebrate = useShelfStore((s) => s.celebrate);

  const [showWhy, setShowWhy] = useState(false);

  const suggestion = useMemo(
    () => getAdaptiveGoalSuggestion(habit, new Date(), dismissedGoalFor),
    [dismissedGoalFor, habit],
  );

  if (!suggestion) return null;

  return (
    <Card id="adaptive-goal-banner" aria-label="Daily goal suggestion">
      <div className={styles.bannerRow}>
        <div className={styles.bannerCopy}>
          <span className={styles.bannerIcon} aria-hidden="true">
            <TrendingUp size={20} strokeWidth={1.75} />
          </span>
          <div>
            <h3 className="type-h3">{suggestion.headline}</h3>
            <p className={styles.bannerSub}>{suggestion.body}</p>
            {showWhy && <p className={styles.whyNote}>{suggestion.reason}</p>}
          </div>
        </div>

        <div className={styles.bannerActions}>
          <button
            type="button"
            className={styles.whyToggle}
            aria-expanded={showWhy}
            onClick={() => setShowWhy((v) => !v)}
          >
            <HelpCircle size={13} strokeWidth={1.75} />
            Why this?
          </button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              void setGoal(suggestion.suggestedGoal);
              celebrate(`Goal updated to ${suggestion.suggestedGoal} min/day.`);
            }}
          >
            Set {suggestion.suggestedGoal} min
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void dismissGoalSuggestion(suggestion.currentGoal)}
          >
            Keep {suggestion.currentGoal} min
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function ReadingMoodCard({readerProfile}: {readerProfile: ReaderProfile}) {
  const files = useShelfStore((s) => s.files);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const [showWhy, setShowWhy] = useState(false);

  const finished = useMemo(() => buildFinishedSet(files), [files]);
  const mood = useMemo(
    () => getReadingMood(readerProfile, CATALOG, finished),
    [finished, readerProfile],
  );

  return (
    <Card id="reading-mood" aria-labelledby="reading-mood-title">
      <div className={styles.moodHeader}>
        <div>
          <p className="type-caption" style={{margin: 0}}>
            Reading Mood
          </p>
          <h2 id="reading-mood-title" className="type-h2" style={{marginTop: 4}}>
            {mood.title}
          </h2>
          <p className="type-small" style={{margin: '4px 0 0', color: 'var(--muted)'}}>
            {mood.subtitle}
          </p>
        </div>
        <button
          type="button"
          className={styles.whyToggle}
          aria-expanded={showWhy}
          onClick={() => setShowWhy((v) => !v)}
        >
          <HelpCircle size={13} strokeWidth={1.75} />
          Why this?
        </button>
      </div>

      {showWhy && <p className={styles.whyNote}>{mood.whyThis}</p>}

      <div className={styles.moodGrid}>
        {mood.picks.map(({book, reason}) => {
          const targetName = bookFileName(book);
          const owned = Object.values(files).some((f) => f.file.name === targetName);
          return (
            <button
              key={book.path}
              type="button"
              className={styles.moodPickBtn}
              title={reason}
              onClick={() => openBookSheet(book)}
            >
              <BookCover
                src={coverSrc(book)}
                title={book.title}
                author={book.author}
                readTimeBadge={readTime(book.words)}
                owned={owned}
              />
              <span className={styles.moodTitle}>{book.title}</span>
              <span className={styles.moodAuthor}>{book.author}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export function EchoesCard() {
  const highlights = useShelfStore((s) => s.highlights);
  const files = useShelfStore((s) => s.files);
  const notebooks = useShelfStore((s) => s.notebooks);
  const navigate = useNavigate();
  const [showWhy, setShowWhy] = useState(false);

  const echo = useMemo(
    () => getEchoesHighlight(highlights, files, notebooks),
    [files, highlights, notebooks],
  );

  if (!echo) return null;

  return (
    <Card id="echoes-card" aria-labelledby="echoes-title">
      <div className={styles.moodHeader}>
        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
          <span className={styles.bannerIcon} aria-hidden="true">
            <Quote size={18} strokeWidth={1.75} />
          </span>
          <div>
            <p className="type-caption" style={{margin: 0}}>
              Echoes · {echo.windowLabel}
            </p>
            <h3 id="echoes-title" className="type-h3" style={{margin: '2px 0 0'}}>
              From {echo.bookTitle}
            </h3>
          </div>
        </div>
        <button
          type="button"
          className={styles.whyToggle}
          aria-expanded={showWhy}
          onClick={() => setShowWhy((v) => !v)}
        >
          <HelpCircle size={13} strokeWidth={1.75} />
          Why this?
        </button>
      </div>

      {showWhy && <p className={styles.whyNote}>{echo.reason}</p>}

      <blockquote className={styles.echoQuote}>
        &ldquo;{echo.highlight.quote.trim()}&rdquo;
      </blockquote>
      {echo.highlight.note && <p className={styles.echoNote}>{echo.highlight.note}</p>}

      <div className={styles.echoFooter}>
        <Pill tone="neutral">{echo.windowLabel}</Pill>
        <Button
          variant="secondary"
          size="sm"
          rightIcon={<ArrowRight size={15} strokeWidth={1.75} />}
          onClick={() => {
            if (echo.bookInLibrary) {
              navigate(
                `/read/${encodeURIComponent(echo.highlight.bookId)}?chapter=${echo.highlight.chapter}&highlight=${encodeURIComponent(echo.highlight.id)}`,
              );
            } else {
              navigate(`/book/${encodeURIComponent(echo.highlight.bookId)}/notes`);
            }
          }}
        >
          {echo.bookInLibrary ? 'Jump to passage' : 'Open notebook'}
        </Button>
      </div>
    </Card>
  );
}

export function WeeklyFiveSection({readerProfile}: {readerProfile: ReaderProfile}) {
  const files = useShelfStore((s) => s.files);
  const openBookSheet = useShelfStore((s) => s.openBookSheet);
  const navigate = useNavigate();
  const [showWhy, setShowWhy] = useState(false);

  const finished = useMemo(() => buildFinishedSet(files), [files]);
  const picks = useMemo(
    () => getWeeklyFive(readerProfile, CATALOG, [], finished),
    [finished, readerProfile],
  );

  return (
    <section id="weekly-five" aria-label="Weekly Five">
      <Carousel
        title="Weekly Five"
        subtitle="Fresh every Monday from your Shelf tastes. Nothing you have already finished."
        headerAction={
          <button
            type="button"
            className={styles.whyToggle}
            aria-expanded={showWhy}
            onClick={() => setShowWhy((v) => !v)}
          >
            <HelpCircle size={13} strokeWidth={1.75} />
            Why this?
          </button>
        }
      >
        {picks.map((pick) => {
          const catalogBook = pick.catalogBook;
          const owned = catalogBook
            ? Object.values(files).some((f) => f.file.name === bookFileName(catalogBook))
            : false;
          return (
            <div key={pick.id} className={styles.weeklyCard}>
              <button
                type="button"
                className={styles.weeklyBtn}
                onClick={() => {
                  if (catalogBook) openBookSheet(catalogBook);
                  else navigate('/library?tab=wishlist');
                }}
              >
                {catalogBook ? (
                  <BookCover
                    src={coverSrc(catalogBook)}
                    title={pick.title}
                    author={pick.author}
                    readTimeBadge={readTime(catalogBook.words)}
                    owned={owned}
                  />
                ) : (
                  <div
                    style={{
                      aspectRatio: '2 / 3',
                      borderRadius: 'var(--radius-card)',
                      border: '1px solid var(--line)',
                      background: 'var(--panel)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Bookmark size={28} strokeWidth={1.75} />
                  </div>
                )}
                <span className={styles.moodTitle}>{pick.title}</span>
                <span className={styles.moodAuthor}>{pick.author}</span>
              </button>
              <p className={styles.weeklyReason}>{pick.reason}</p>
            </div>
          );
        })}
      </Carousel>
      {showWhy && (
        <p className={styles.whyNote}>
          Ranked locally using your Reading Profile: finished books count +5, highlights and notes +3,
          saved words +2, opened books +1, and paused/abandoned books -2.
        </p>
      )}
    </section>
  );
}

export function RecapBanner({readerProfile}: {readerProfile: ReaderProfile}) {
  const sessions = useShelfStore((s) => s.sessions);
  const highlights = useShelfStore((s) => s.highlights);
  const threads = useShelfStore((s) => s.threads);
  const ripples = useShelfStore((s) => s.ripples);
  const links = useShelfStore((s) => s.links);
  const words = useShelfStore((s) => s.words);
  const files = useShelfStore((s) => s.files);
  const profile = useShelfStore((s) => s.profile);

  const [openStory, setOpenStory] = useState<RecapStoryData | null>(null);

  const openMode = (mode: 'monthly' | 'yearly') => {
    setOpenStory(
      buildRecapData({
        mode,
        profile: readerProfile,
        sessions,
        highlights,
        threads,
        ripples,
        links,
        words,
        files,
      }),
    );
  };

  return (
    <>
      <Card id="recap-banner" aria-label="Monthly Recap and Reading DNA">
        <div className={styles.bannerRow}>
          <div className={styles.bannerCopy}>
            <span className={styles.bannerIcon} aria-hidden="true">
              <Sparkles size={20} strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="type-h3">
                {readerProfile.persona.emoji} {readerProfile.persona.label}
              </h3>
              <p className={styles.bannerSub}>{readerProfile.persona.tagline}</p>
            </div>
          </div>

          <div className={styles.bannerActions}>
            <Button variant="secondary" size="sm" onClick={() => openMode('monthly')}>
              Monthly Recap
            </Button>
            <Button variant="primary" size="sm" onClick={() => openMode('yearly')}>
              Reading DNA
            </Button>
          </div>
        </div>
      </Card>

      <StoryCards
        open={Boolean(openStory)}
        story={openStory}
        readerName={profile?.name}
        onClose={() => setOpenStory(null)}
      />
    </>
  );
}
