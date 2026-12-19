import {ArrowRight, Check} from 'lucide-react';
import {useEffect, useState} from 'react';
import {GOAL_OPTIONS} from '../lib/habit';
import {AVATAR_EMOJIS, ONBOARDING_INTERESTS} from '../lib/interests';
import {useShelfStore} from '../store/useShelfStore';
import {Button, Sheet} from '../ui';
import styles from './OnboardingSheet.module.css';

export function OnboardingSheet() {
  const open = useShelfStore((s) => s.onboardingOpen);
  const saveProfile = useShelfStore((s) => s.saveProfile);
  const habitGoal = useShelfStore((s) => s.habit.goal);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState<string>('📚');
  const [interests, setInterests] = useState<string[]>([]);
  const [dailyGoal, setDailyGoal] = useState<number>(habitGoal || 10);

  useEffect(() => {
    if (open && habitGoal) {
      setDailyGoal(habitGoal);
    }
  }, [open, habitGoal]);

  const toggleInterest = (topic: string) => {
    setInterests((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic],
    );
  };

  const handleSkip = async () => {
    await saveProfile({
      name: name.trim(),
      avatarEmoji,
      interests,
      onboardingCompleted: true,
    });
  };

  const handleFinish = async () => {
    await saveProfile({
      name: name.trim(),
      avatarEmoji,
      interests,
      dailyGoal,
      onboardingCompleted: true,
    });
  };

  const stepTitles: Record<1 | 2 | 3, string> = {
    1: 'What should we call you?',
    2: 'Pick a few interests',
    3: 'Set your daily reading goal',
  };

  return (
    <Sheet
      open={open}
      onClose={() => void handleSkip()}
      title={stepTitles[step]}
      titleId="onboarding-title"
      id="onboarding-sheet"
      desktopMode="modal"
    >
      <div>
        <div className={styles.stepMeta}>
          <div className={styles.stepDots} aria-hidden="true">
            {[1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={[styles.stepDot, step === idx ? styles.stepDotActive : '']
                  .filter(Boolean)
                  .join(' ')}
              />
            ))}
          </div>
          <span className={styles.stepLabel}>Step {step} of 3</span>
        </div>

        {step === 1 && (
          <div className={styles.stack}>
            <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
              No account needed. Your books, highlights, and reading habit stay private on this device.
            </p>

            <div>
              <label className={styles.fieldLabel} htmlFor="onboarding-name">
                Your first name or nickname (optional)
              </label>
              <input
                id="onboarding-name"
                className="input"
                type="text"
                maxLength={32}
                placeholder="e.g. Joy"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <span className={styles.fieldLabel}>Pick an avatar emoji (optional)</span>
              <div className={styles.emojiGrid} role="group" aria-label="Avatar emoji">
                {AVATAR_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-pressed={avatarEmoji === emoji}
                    className={[styles.emojiBtn, avatarEmoji === emoji ? styles.emojiBtnActive : '']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setAvatarEmoji((prev) => (prev === emoji ? '' : emoji))}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className={styles.stack}>
            <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
              Discover shelves will surface your favourites first. Choose as many as you like.
            </p>
            <div className={styles.interestGrid} role="group" aria-label="Reading interests">
              {ONBOARDING_INTERESTS.map((topic) => {
                const selected = interests.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    aria-pressed={selected}
                    className={[styles.interestBtn, selected ? styles.interestBtnActive : '']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => toggleInterest(topic)}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className={styles.stack}>
            <p className="type-body" style={{margin: 0, color: 'var(--muted)'}}>
              Five minutes beats zero. You can change this anytime.
            </p>
            <div className={styles.goalGrid} role="group" aria-label="Daily reading goal">
              {GOAL_OPTIONS.map(([mins, label, line]) => {
                const active = dailyGoal === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={active}
                    className={[styles.goalBtn, active ? styles.goalBtnActive : '']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setDailyGoal(mins)}
                  >
                    <span className={styles.goalTitle}>
                      {mins} min · {label}
                    </span>
                    <span className={styles.goalDesc}>{line}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className={styles.footerActions}>
          <Button variant="ghost" id="onboarding-skip" onClick={() => void handleSkip()}>
            Skip
          </Button>

          <div className={styles.rightActions}>
            {step > 1 && (
              <Button variant="secondary" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
                Back
              </Button>
            )}
            {step < 3 ? (
              <Button
                variant="primary"
                rightIcon={<ArrowRight size={18} strokeWidth={1.75} />}
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              >
                Continue
              </Button>
            ) : (
              <Button
                variant="primary"
                leftIcon={<Check size={18} strokeWidth={1.75} />}
                onClick={() => void handleFinish()}
              >
                Start reading
              </Button>
            )}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
