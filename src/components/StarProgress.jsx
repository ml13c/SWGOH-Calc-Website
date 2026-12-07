import { SHARDS_TO_7_STARS, STAR_SHARD_TOTALS } from '../constants.js';
import styles from '../styles/Form.module.css';

// Tick marks where each star level starts (1 to 6 stars).
const TICKS = STAR_SHARD_TOTALS.slice(1, -1).map((total) => (total / SHARDS_TO_7_STARS) * 100);

/**
 * Progress bar toward 7 stars.
 * @param {{ remaining: number, label?: string }} props  remaining: shards still needed
 */
export default function StarProgress({ remaining, label = 'Shards toward 7 stars' }) {
  const owned = SHARDS_TO_7_STARS - remaining;
  const percent = (owned / SHARDS_TO_7_STARS) * 100;
  return (
    <div className={styles.progress}>
      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={SHARDS_TO_7_STARS}
        aria-valuenow={owned}
        aria-valuetext={`${owned} of ${SHARDS_TO_7_STARS} shards`}
      >
        <div className={styles.progressFill} style={{ width: `${percent}%` }} />
        {TICKS.map((left) => (
          <span key={left} className={styles.progressTick} style={{ left: `${left}%` }} />
        ))}
      </div>
      <span className={styles.progressText}>
        {owned} / {SHARDS_TO_7_STARS} shards ({Math.floor(percent)}%)
      </span>
    </div>
  );
}
