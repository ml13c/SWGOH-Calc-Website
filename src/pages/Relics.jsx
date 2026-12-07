import { useLocation } from 'react-router';
import ShareButton from '../components/ShareButton.jsx';
import { parseWholeNumber } from '../calculators/input.js';
import { calculateRelics } from '../calculators/relics.js';
import relics from '../data/relics.json';
import styles from '../styles/Form.module.css';
import { useRememberedInputs } from '../remember.js';
import { useQueryState } from '../urlState.js';

const LEVELS = Object.keys(relics.levels)
  .map(Number)
  .sort((a, b) => a - b);
const CURRENT_OPTIONS = LEVELS.slice(0, -1).map(String);
const DESIRED_OPTIONS = LEVELS.slice(1).map(String);

const number = new Intl.NumberFormat('en-US');

export default function Relics() {
  // In the URL, so the address is a share link (#/relics?from=5&to=9&refresh=1), and saved for next visit.
  useRememberedInputs('relics');
  const location = useLocation();
  const [currentParam, setCurrent] = useQueryState('from');
  const [desiredParam, setDesired] = useQueryState('to');
  const [refreshes, setRefreshes] = useQueryState('refresh');
  const current = CURRENT_OPTIONS.includes(currentParam) ? currentParam : '';
  const desired = DESIRED_OPTIONS.includes(desiredParam) ? desiredParam : '';

  const refreshCount = parseWholeNumber(refreshes);
  const refreshesInvalid = refreshes.trim() !== '' && refreshCount === null;
  const result = refreshesInvalid
    ? null
    : calculateRelics({
        relics,
        current: parseWholeNumber(current),
        desired: parseWholeNumber(desired),
        cantinaRefreshes: refreshCount,
      });

  return (
    <section className={styles.page}>
      <h4>Relics</h4>
      <p>
        <label htmlFor="relic-current">Select current relic:</label>
      </p>
      <div className={styles.field}>
        <select id="relic-current" value={current} onChange={(event) => setCurrent(event.target.value)}>
          <option value="" />
          {CURRENT_OPTIONS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
      </div>

      <p>
        <label htmlFor="relic-desired">Select desired relic:</label>
      </p>
      <div className={styles.field}>
        <select id="relic-desired" value={desired} onChange={(event) => setDesired(event.target.value)}>
          <option value="" />
          {DESIRED_OPTIONS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label htmlFor="relic-refreshes">Enter Cantina refresh amount:</label>
        <input
          id="relic-refreshes"
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={refreshes}
          onChange={(event) => setRefreshes(event.target.value)}
        />
      </div>
      {refreshesInvalid && <p className={styles.hint}>Enter a whole number of refreshes (0 or more).</p>}

      <div className={styles.result} aria-live="polite">
        {result?.status === 'invalid' && <p className={styles.hint}>{result.message}</p>}
        {result?.status === 'ok' && (
          <>
            <p>Relic materials needed:</p>
            <ul className={styles.list}>
              {result.materials.map((material) => (
                <li key={material.key}>
                  {material.name}: {number.format(material.amount)}
                </li>
              ))}
            </ul>
            {result.signal.length > 0 && (
              <>
                <div className={styles.result}>
                  {result.signal.map((item) => (
                    <p key={item.key}>
                      Days to farm {item.name}:{' '}
                      {item.days === null ? <span className={styles.hint}>no drop rate known yet</span> : Math.round(item.days)}
                    </p>
                  ))}
                </div>
                <p>
                  Total days to farm signal data: <strong>{Math.round(result.totalSignalDays)}</strong>
                  {result.unknownSignal.length > 0 && ` (not counting ${result.unknownSignal.join(', ')})`}
                </p>
              </>
            )}
            <ShareButton key={location.search} title={`Relic ${current} to ${desired} materials`} />
          </>
        )}
      </div>
    </section>
  );
}
