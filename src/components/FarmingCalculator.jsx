import { useId, useState } from 'react';
import { battlesPerDay, calculateFarming, outdatedLocationWarnings, shardsRemaining } from '../calculators/farming.js';
import { parseWholeNumber } from '../calculators/input.js';
import { MAX_STARS } from '../constants.js';
import farming from '../data/farming.json';
import { formatDate } from '../format.js';
import styles from '../styles/Form.module.css';

const STAR_OPTIONS = Array.from({ length: MAX_STARS + 1 }, (_, stars) => stars);

/** Units of one combat type as [id, unit] pairs, in the file's (alphabetical) order. */
function unitsOf(combatType) {
  return Object.entries(farming.units).filter(([, unit]) => unit.combatType === combatType);
}
const UNITS = { character: unitsOf('character'), ship: unitsOf('ship') };

function formatDays(days) {
  return days.toFixed(1);
}

/**
 * Days-to-7-stars calculator, shared by the Characters and Ships pages.
 * @param {{ combatType: 'character' | 'ship' }} props
 */
export default function FarmingCalculator({ combatType }) {
  const id = useId();
  const noun = combatType === 'ship' ? 'ship' : 'character';
  const Noun = combatType === 'ship' ? 'Ship' : 'Character';

  const [unitId, setUnitId] = useState('');
  const [stars, setStars] = useState('');
  const [shards, setShards] = useState('');
  const [refreshes, setRefreshes] = useState('');

  const unit = farming.units[unitId];
  const starCount = parseWholeNumber(stars);
  const shardCount = parseWholeNumber(shards);
  const refreshCount = parseWholeNumber(refreshes);
  const shardsInvalid = shards.trim() !== '' && shardCount === null;
  const refreshesInvalid = refreshes.trim() !== '' && refreshCount === null;

  const remaining = shardsInvalid ? null : shardsRemaining(starCount, shardCount);
  const battles = refreshesInvalid ? null : battlesPerDay(refreshCount);
  const result =
    shardsInvalid || refreshesInvalid
      ? null
      : calculateFarming({ unit, stars: starCount, shards: shardCount, refreshes: refreshCount });
  const warnings = outdatedLocationWarnings(unit, farming.outdatedLocations);

  return (
    <>
      <p>
        <label htmlFor={`${id}-unit`}>Choose a {noun}:</label>
      </p>
      <div className={styles.field}>
        <select id={`${id}-unit`} value={unitId} onChange={(event) => setUnitId(event.target.value)}>
          <option value="">choose</option>
          {UNITS[combatType].map(([unitKey, option]) => (
            <option key={unitKey} value={unitKey}>
              {option.name}
            </option>
          ))}
        </select>
      </div>

      <p>
        <label htmlFor={`${id}-stars`}>How many stars?</label>
      </p>
      <div className={styles.field}>
        <select id={`${id}-stars`} value={stars} onChange={(event) => setStars(event.target.value)}>
          <option value="">choose</option>
          {STAR_OPTIONS.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </div>
      {remaining !== null && <p>Shards remaining: {remaining}</p>}

      <p>How many shards?</p>
      <div className={styles.field}>
        <label htmlFor={`${id}-shards`}>Enter shard amount:</label>
        <input
          id={`${id}-shards`}
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={shards}
          onChange={(event) => setShards(event.target.value)}
        />
      </div>
      {shardsInvalid && <p className={styles.hint}>Enter a whole number of shards (0 or more).</p>}

      <p>How many refreshes a day?</p>
      <div className={styles.field}>
        <label htmlFor={`${id}-refreshes`}>Enter refresh amount:</label>
        <input
          id={`${id}-refreshes`}
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={refreshes}
          onChange={(event) => setRefreshes(event.target.value)}
        />
      </div>
      {refreshesInvalid && <p className={styles.hint}>Enter a whole number of refreshes (0 or more).</p>}
      {battles !== null && unit?.nodes > 0 && <p>Total battles: {battles} a day per node</p>}

      <div className={styles.result} aria-live="polite">
        {unit && (
          <>
            <p>
              {Noun}: {unit.name}
            </p>
            <p>Location: {unit.locations.join(', ') || 'unknown'}</p>
            <p className={styles.hint}>Farm locations checked: {formatDate(unit.checked ?? farming.checked)}</p>
            {warnings.map((warning) => (
              <p key={warning.location} className={styles.hint}>
                ⚠ {warning.location} is out of date: {warning.reason}
                {warning.affectsDays &&
                  ` The day count below includes ${unit.shipmentShardsPerDay} shipment shards a day that may have come from this store, so it may be too low.`}
              </p>
            ))}
          </>
        )}
        {result?.status === 'ok' && (
          <p>
            Will obtain {result.shardsNeeded} shards in: <strong>{formatDays(result.days)} days</strong>
          </p>
        )}
        {result?.status === 'done' && <p>Already at 7 stars, nothing left to farm.</p>}
        {result?.status === 'unfarmable' && (
          <p>
            {unit.name} can&apos;t be farmed from energy nodes or shipments, so there is no day count. Get the
            remaining {result.shardsNeeded} shards from the sources listed above.
          </p>
        )}
        {result?.status === 'unknown' && (
          <p>
            Unknown: {unit.name} isn&apos;t on any energy node, and we haven&apos;t checked yet whether a store sells
            its shards, so there is no day count. Get the remaining {result.shardsNeeded} shards from the sources listed
            above.
          </p>
        )}
        {result?.status !== 'unfarmable' &&
          result?.status !== 'unknown' &&
          result?.notes.map((note) => <p key={note}>{note}</p>)}
        {unit && !result && !shardsInvalid && !refreshesInvalid && (
          <p className={styles.hint}>Choose a star level to see how long it takes.</p>
        )}
      </div>
    </>
  );
}
