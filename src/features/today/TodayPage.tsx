import {ArrowRight, HardDriveDownload, Moon, Sun, Sunset} from 'lucide-react';
import {useEffect, useMemo} from 'react';
import {Link} from 'react-router-dom';
import {SHELVES, shelfBooks} from '../../data/catalog';
import {getBackupPromptReason} from '../../lib/backup';
import {calculateStreak, dayKey, dayOfYear, metGoal, secondsOn} from '../../lib/habit';
import {useShelfStore} from '../../store/useShelfStore';
import {Button, Card, Carousel, PageTransition} from '../../ui';
import {BookCard} from '../discover/BookCard';
import {
  AdaptiveGoalBanner,
  EchoesCard,
  ReadingMoodCard,
  RecapBanner,
  useReaderProfile,
  WeeklyFiveSection,
} from '../insights/TodayInsights';
import {ContinueCard} from './ContinueCard';
import {GoalRing} from './GoalRing';
import {HistoryFacts} from './HistoryFacts';
import styles from './TodayPage.module.css';
import {TodaysThree} from './TodaysThree';
import {WordBankCard} from './WordBankCard';

export function TodayPage() {
  const habit = useShelfStore((s) => s.habit);
  const profile = useShelfStore((s) => s.profile);
  const files = useShelfStore((s) => s.files);
  const highlights = useShelfStore((s) => s.highlights);
  const notebooks = useShelfStore((s) => s.notebooks);
  const lastBackupAt = useShelfStore((s) => s.lastBackupAt);
  const backupReminderDismissedUntil = useShelfStore((s) => s.backupReminderDismissedUntil);
  const dismissBackupReminder = useShelfStore((s) => s.dismissBackupReminder);
  const setSettingsSheetOpen = useShelfStore((s) => s.setSettingsSheetOpen);
  const setLastView = useShelfStore((s) => s.setLastView);
  const setStreakSheetOpen = useShelfStore((s) => s.setStreakSheetOpen);

  useEffect(() => {
    setLastView('/today');
  }, [setLastView]);

  const readerProfile = useReaderProfile();

  const hour = new Date().getHours();
  const greetingText =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const GreetingIcon = hour < 12 ? Sun : hour < 17 ? Sunset : Moon;
  const personalizedGreeting = profile?.name
    ? `${profile.name}'s Shelf · ${greetingText}`
    : greetingText;

  const today = dayKey();
  const secondsToday = secondsOn(habit.days, today);
  const minutes = Math.floor(secondsToday / 60);
  const done = metGoal(habit, today);
  const streakDays = calculateStreak(habit);

  const headline = done
    ? 'Goal smashed. Proud of you.'
    : minutes
      ? `You are ${habit.goal - minutes} min from today's goal.`
      : 'Your brain snack is ready.';

  const subtext = done
    ? streakDays > 1
      ? `${streakDays} days in a row. Keep the fire going tomorrow.`
      : 'Day 1 of your streak. Come back tomorrow to keep it going.'
    : streakDays
      ? `${streakDays}-day streak. Read a little today to keep it.`
      : 'A few minutes of reading a day beats an hour of scrolling.';

  const fileList = Object.values(files);
  const booksCount = fileList.filter((f) => f.kind === 'Books').length;
  const finishedCount = fileList.filter((f) => f.kind === 'Books' && f.status === 'finished').length;
  const notesAndHighlightsCount =
    highlights.filter((h) => !h.deletedAt).length + Object.keys(notebooks).length;
  const backupPrompt = getBackupPromptReason({
    lastBackupAt,
    dismissedUntil: backupReminderDismissedUntil,
    booksCount,
    finishedCount,
    streakDays,
    notesAndHighlightsCount,
  });

  const todayShelf = SHELVES[dayOfYear() % SHELVES.length];
  const picks = useMemo(() => shelfBooks(todayShelf.id), [todayShelf.id]);

  return (
    <PageTransition>
      <main id="today" className="container page-stack">
        <header className={styles.greetingRow}>
          <div className={styles.greetingCopy}>
            <p className={['type-caption', styles.eyebrowRow].join(' ')} id="greeting">
              <GreetingIcon size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{personalizedGreeting}</span>
            </p>
            <h1 className="type-h1" id="today-headline">
              {headline}
            </h1>
            <p className={['type-small', styles.subtext].join(' ')} id="today-sub">
              {subtext}
            </p>
          </div>

          <GoalRing
            minutes={minutes}
            goal={habit.goal}
            fraction={secondsToday / (habit.goal * 60)}
            onClick={() => setStreakSheetOpen(true)}
          />
        </header>

        {backupPrompt && (
          <Card id="backup-reminder" aria-label="Backup reminder">
            <div className={styles.bankBanner}>
              <div className={styles.bankCopy}>
                <span className={styles.bankIcon} aria-hidden="true">
                  <HardDriveDownload size={20} strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="type-h3">{backupPrompt.headline}</h3>
                  <p className={styles.bankMeta}>{backupPrompt.body}</p>
                </div>
              </div>
              <div className={styles.backupActions}>
                <Button variant="primary" onClick={() => setSettingsSheetOpen(true)}>
                  Back up now
                </Button>
                <Button variant="ghost" onClick={() => void dismissBackupReminder()}>
                  Later
                </Button>
              </div>
            </div>
          </Card>
        )}

        <AdaptiveGoalBanner />
        <ContinueCard readerProfile={readerProfile} />
        <ReadingMoodCard readerProfile={readerProfile} />
        <EchoesCard />
        <TodaysThree />
        <WeeklyFiveSection readerProfile={readerProfile} />
        <HistoryFacts />
        <WordBankCard />
        <RecapBanner readerProfile={readerProfile} />

        <div id="picks">
          <Carousel
            title={`Today's pick: ${todayShelf.title}`}
            subtitle={todayShelf.description}
            headerAction={
              <Link className={styles.seeAllLink} to={`/discover/${todayShelf.id}`}>
                See all <ArrowRight size={16} strokeWidth={1.75} />
              </Link>
            }
          >
            {picks.map((entry) => (
              <BookCard key={entry.path} entry={entry} />
            ))}
          </Carousel>
        </div>
      </main>
    </PageTransition>
  );
}
