import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { shardsRemaining } from '../calculators/farming.js';
import { parseWholeNumber } from '../calculators/input.js';
import { ENERGY_LABELS, parseQueue, planQueue, queueParam } from '../calculators/queue.js';
import Portrait from '../components/Portrait.jsx';
import ShareButton from '../components/ShareButton.jsx';
import StarProgress from '../components/StarProgress.jsx';
import { MAX_STARS } from '../constants.js';
import { useRememberedInputs } from '../remember.js';
import styles from '../styles/Form.module.css';
import { ALL_UNITS, UNITS_BY_TYPE } from '../units.js';
import { useQueryState } from '../urlState.js';

const STAR_OPTIONS = Array.from({ length: MAX_STARS + 1 }, (_, stars) => String(stars));
const isUnit = (key) => ALL_UNITS.has(key);
const findUnit = (key) => ALL_UNITS.get(key);
const day = (days) => days.toFixed(1);

/**
 * Farming queue: several units, the order to farm them and the total days.
 * The queue is in the address (#/queue?u=darth-vader.3.10&u=executor.5&refresh=2), so it can
 * be shared, and it's saved so it's still there next visit.
 */
export default function Queue() {
  useRememberedInputs('queue');
  const id = useId();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [refreshes, setRefreshes] = useQueryState('refresh');
  const [order, setOrder] = useQueryState('order', 'quickest');
  const [adding, setAdding] = useState({ key: '', stars: '0', shards: '' });

  const entries = parseQueue(params.getAll('u'), isUnit);
  const refreshCount = parseWholeNumber(refreshes);
  const refreshesInvalid = refreshes.trim() !== '' && refreshCount === null;
  const plan = planQueue(entries, findUnit, refreshesInvalid ? null : refreshCount, order === 'added' ? 'added' : 'quickest');
  const planned = refreshesInvalid ? [] : plan.planned;
  const inQueue = new Set(entries.map((entry) => entry.key));

  // A change made before the previous one has rendered builds on it, so quick edits never undo each other.
  const unrendered = useRef(null);
  useEffect(() => {
    unrendered.current = null;
  }, [params]);

  /** @param {(current: import('../calculators/queue.js').QueueEntry[]) => import('../calculators/queue.js').QueueEntry[]} update */
  function updateEntries(update) {
    const next = update(unrendered.current ?? entries);
    unrendered.current = next;
    setParams(
      (previous) => {
        const updated = new URLSearchParams(previous);
        updated.delete('u');
        for (const entry of next) updated.append('u', queueParam(entry));
        return updated;
      },
      { replace: true },
    );
  }
  const change = (key, field) => (event) => {
    const value = event.target.value;
    updateEntries((current) => current.map((entry) => (entry.key === key ? { ...entry, [field]: value } : entry)));
  };
  const remove = (key) => updateEntries((current) => current.filter((entry) => entry.key !== key));

  function add(event) {
    event.preventDefault();
    if (!adding.key) return;
    const entry = { ...adding, shards: parseWholeNumber(adding.shards) ? String(parseWholeNumber(adding.shards)) : '' };
    updateEntries((current) => [...current.filter((item) => item.key !== entry.key), entry]);
    setAdding({ key: '', stars: '0', shards: '' });
  }

  function row(entry, unit, details) {
    const remaining = shardsRemaining(parseWholeNumber(entry.stars), parseWholeNumber(entry.shards || '0'));
    return (
      <li key={entry.key} className={styles.queueItem}>
        <div className={styles.unitHeader}>
          <Portrait key={unit.key} unit={unit} size={48} />
          <div>
            <p>
              <Link to={`/${unit.combatType === 'ship' ? 'ships' : 'characters'}/${unit.key}`}>{unit.name}</Link>
            </p>
            {details}
          </div>
        </div>
        {remaining !== null && <StarProgress remaining={remaining} label={`${unit.name}: shards toward 7 stars`} />}
        <div className={styles.queueInputs}>
          <label>
            Stars{' '}
            <select value={entry.stars} onChange={change(entry.key, 'stars')}>
              {STAR_OPTIONS.map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <label>
            Shards{' '}
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={entry.shards}
              onChange={change(entry.key, 'shards')}
            />
          </label>
          <button type="button" className={styles.linkButton} onClick={() => remove(entry.key)}>
            Remove<span className={styles.visuallyHidden}> {unit.name}</span>
          </button>
        </div>
      </li>
    );
  }

  return (
    <section className={styles.page}>
      <h3>Farming queue</h3>
      <p>
        Add the units you want to farm to see the order to farm them in and how many days they take altogether. You
        can also add a unit from the Characters or Ships page.
      </p>

      <form className={styles.addForm} onSubmit={add}>
        <div>
          <label htmlFor={`${id}-unit`}>Unit</label>
          <select
            id={`${id}-unit`}
            value={adding.key}
            onChange={(event) => setAdding({ ...adding, key: event.target.value })}
          >
            <option value="">choose</option>
            {[
              ['Characters', UNITS_BY_TYPE.character],
              ['Ships', UNITS_BY_TYPE.ship],
            ].map(([group, units]) => (
              <optgroup key={group} label={group}>
                {units.map((unit) => (
                  <option key={unit.key} value={unit.key}>
                    {unit.name}
                    {inQueue.has(unit.key) ? ' (in queue)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-stars`}>Stars now</label>
          <select
            id={`${id}-stars`}
            value={adding.stars}
            onChange={(event) => setAdding({ ...adding, stars: event.target.value })}
          >
            {STAR_OPTIONS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-shards`}>Shards</label>
          <input
            id={`${id}-shards`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={adding.shards}
            onChange={(event) => setAdding({ ...adding, shards: event.target.value })}
          />
        </div>
        <button type="submit" className={styles.button} disabled={!adding.key}>
          Add to queue
        </button>
      </form>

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
      <p>
        <label htmlFor={`${id}-order`}>Farming order:</label>
      </p>
      <div className={styles.field}>
        <select id={`${id}-order`} value={order} onChange={(event) => setOrder(event.target.value)}>
          <option value="quickest">Quickest first (recommended)</option>
          <option value="added">The order I added them</option>
        </select>
      </div>

      <div className={styles.result} aria-live="polite">
        {entries.length === 0 && <p className={styles.hint}>Your queue is empty.</p>}
        {planned.length > 0 && (
          <p>
            {planned.length === 1 ? 'It reaches' : `All ${planned.length} reach`} 7 stars in:{' '}
            <strong>{day(plan.totalDays)} days</strong>
            {plan.noDayCount.length > 0 && ` (not counting ${plan.noDayCount.length} without a day count, below)`}
          </p>
        )}
        {planned.length > 0 && (
          <>
            <h4 className={styles.queueHeading}>Order to farm them</h4>
            <ol className={styles.queueList}>
              {planned.map(({ entry, unit, result, energy, start, finish }) =>
                row(
                  entry,
                  unit,
                  <p className={styles.queueDetails}>
                    {result.status === 'done'
                      ? 'Already at 7 stars.'
                      : energy.length
                        ? `Day ${day(start)} to ${day(finish)} on ${energy.map((type) => ENERGY_LABELS[type]).join(' + ')}`
                        : `Done by day ${day(finish)} from store shipments`}
                    {result.status !== 'done' && ` · ${result.shardsNeeded} shards`}
                    {result.shipmentsUnknown && result.status === 'ok' && ' · store shipments not checked yet'}
                  </p>,
                ),
              )}
            </ol>
          </>
        )}
        {plan.noDayCount.length > 0 && (
          <>
            <h4 className={styles.queueHeading}>No day count</h4>
            <ul className={styles.queueList}>
              {plan.noDayCount.map(({ entry, unit, result }) =>
                row(
                  entry,
                  unit,
                  <p className={styles.queueDetails}>
                    {result.status === 'unknown'
                      ? "Not on any energy node, and its store shipments haven't been checked yet."
                      : "Can't be farmed from energy nodes or shipments."}{' '}
                    Get it from: {unit.locations.join(', ') || 'unknown'}
                  </p>,
                ),
              )}
            </ul>
          </>
        )}
        {planned.length > 0 && (
          <p className={styles.hint}>
            This assumes you farm one unit at a time on each energy type (Energy for Light and Dark Side battles,
            Cantina energy, Fleet energy) with the refreshes above, while store shipments keep coming in for every
            unit. Units on different energy types are farmed at the same time.
          </p>
        )}
        {entries.length > 0 && (
          <ShareButton key={location.search} title={`Farming queue: ${entries.length} units`} />
        )}
      </div>
    </section>
  );
}
