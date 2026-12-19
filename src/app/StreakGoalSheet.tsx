import {Check, Flame} from 'lucide-react';
import {
  calculateStreak,
  dayKey,
  GOAL_OPTIONS,
  metGoal,
  secondsOn,
} from '../lib/habit';
import {useShelfStore} from '../store/useShelfStore';
import {Sheet} from '../ui';
import styles from './StreakGoalSheet.module.css';

interface StreakGoalSheetProps {
  open: boolean;
  onClose: () => void;
}

export function StreakGoalSheet({open, onClose}: StreakGoalSheetProps) {
  const habit = useShelfStore((s) => s.habit);
  const setGoal = useShelfStore((s) => s.setGoal);

  const streakDays = calculateStreak(habit);
  const todaySeconds = secondsOn(habit.days, dayKey());
  const todayMinutes = Math.floor(todaySeconds / 60);

  const weekDays = Array.from({length: 7}, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const key = dayKey(d);
    const secs = secondsOn(habit.days, key);
    return {
      key,
      label: d.toLocaleDateString(undefined, {weekday: 'narrow'}),
      isToday: idx === 6,
      met: metGoal(habit, key),
      started: secs > 0,
      minutes: Math.floor(secs / 60),
    };
  });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Streak and daily goal"
      id="goal-dialog"
      desktopMode="modal"
    >
      <div className={styles.wrap}>
        <div className={styles.summary}>
          <div className={styles.streakBlock}>
            <span className={styles.streakIcon} aria-hidden="true">
              <Flame size={22} strokeWidth={1.75} />
            </span>
            <div>
              <div className={[styles.streakNum, 'tabular-nums'].join(' ')}>
                {streakDays} {streakDays === 1 ? 'day' : 'days'}
              </div>
              <div className={styles.muted}>Current reading streak</div>
            </div>
          </div>
          <div className="tabular-nums" style={{textAlign: 'right'}}>
            <strong>{todayMinutes} min</strong>
            <div className={styles.muted}>of {habit.goal} min today</div>
          </div>
        </div>

        <div className={styles.weekSection}>
          <h3 className="type-h3">Last 7 days</h3>
          <div className={styles.weekStrip} id="week">
            {weekDays.map((day) => (
              <div
                key={day.key}
                className={[styles.dayCell, day.isToday ? styles.dayCellToday : '']
                  .filter(Boolean)
                  .join(' ')}
                title={`${day.minutes} min read`}
              >
                <span>{day.label}</span>
                <span
                  className={[
                    styles.dayDot,
                    day.met ? styles.dayDotMet : day.started ? styles.dayDotStarted : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {day.met ? <Check size={14} strokeWidth={2.5} /> : day.minutes || ''}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.weekSection}>
          <h3 className="type-h3">Daily goal</h3>
          <p className={styles.muted} style={{margin: 0}}>
            Pick what feels easy. Easy is what you keep doing.
          </p>
          <div className={styles.goalList} id="goal-options">
            {GOAL_OPTIONS.map(([minutes, name, line]) => {
              const active = habit.goal === minutes;
              return (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={active}
                  className={[styles.goalOption, active ? styles.goalOptionActive : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => {
                    void setGoal(minutes);
                    onClose();
                  }}
                >
                  <span className={styles.goalText}>
                    <span className={styles.goalTitle}>
                      {name} · {minutes} min
                    </span>
                    <span className={styles.goalDesc}>{line}</span>
                  </span>
                  {active && <Check size={18} strokeWidth={2} color="var(--accent)" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
