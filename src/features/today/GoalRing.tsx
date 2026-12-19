import styles from './TodayPage.module.css';

interface GoalRingProps {
  minutes: number;
  goal: number;
  fraction: number;
  onClick: () => void;
}

export function GoalRing({minutes, goal, fraction, onClick}: GoalRingProps) {
  const clamped = Math.min(1, Math.max(0, fraction));
  return (
    <button
      type="button"
      className={styles.ringTrigger}
      id="ring"
      onClick={onClick}
      aria-label={`${minutes} of ${goal} minutes read today. Open streak and daily goal settings.`}
    >
      <svg viewBox="0 0 100 100" className={styles.ringSvg} aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="var(--line)"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray="263.9"
          strokeDashoffset={263.9 * (1 - clamped)}
          strokeOpacity={clamped === 0 ? 0 : 1}
        />
      </svg>
      <div className={styles.ringCenter}>
        <span className={[styles.ringNum, 'tabular-nums'].join(' ')}>
          {Math.min(minutes, 999)}m
        </span>
        <span className={[styles.ringSub, 'tabular-nums'].join(' ')}>of {goal}m</span>
      </div>
    </button>
  );
}
