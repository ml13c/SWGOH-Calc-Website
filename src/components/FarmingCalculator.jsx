import { useId, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import {
  battlesPerDay,
  calculateFarming,
  farmingUnit,
  outdatedLocationWarnings,
  shardsRemaining,
} from '../calculators/farming.js';
import { parseWholeNumber } from '../calculators/input.js';
import { ROLE_OPTIONS, SIDE_OPTIONS, SOURCE_OPTIONS, filterUnits } from '../calculators/unitSearch.js';
import { MAX_STARS } from '../constants.js';
import farming from '../data/farming.json';
import meta from '../data/meta.json';
import nodes from '../data/nodes.json';
import units from '../data/units.json';
import { formatDate } from '../format.js';
import styles from '../styles/Form.module.css';
import { useQueryState } from '../urlState.js';
import ShareButton from './ShareButton.jsx';

const STAR_OPTIONS = Array.from({ length: MAX_STARS + 1 }, (_, stars) => String(stars));
const QUICK_PICKS = 8;
const NO_FILTERS = { query: '', side: '', role: '', source: '' };

// Every unit in the game (units.json, sorted by name), with its node drops (nodes.json)
// and, if someone has checked it, its store info (farming.json).
const ALL_UNITS = new Map(
  units.units.map((unit) => [
    unit.key,
    farmingUnit(unit, nodes.units[unit.key], farming.units[unit.key], farming.checked),
  ]),
);
const UNITS = {
  character: [...ALL_UNITS.values()].filter((unit) => unit.combatType === 'character'),
  ship: [...ALL_UNITS.values()].filter((unit) => unit.combatType === 'ship'),
};

/** "Dark Side Battles: 4-A (Hard) (2 shards a win), Fleet Arena Store" */
function locationText(unit) {
  const nodeText = unit.nodes.map(
    (drop) => `${drop.location} (${drop.shardsPerWin} shard${drop.shardsPerWin === 1 ? '' : 's'} a win)`,
  );
  return [...nodeText, ...unit.locations.slice(unit.nodes.length)].join(', ');
}

function formatDays(days) {
  return days.toFixed(1);
}

/**
 * Days-to-7-stars calculator, shared by the Characters and Ships pages.
 * The chosen unit is in the path and the inputs in the query string
 * (#/characters/darth-vader?stars=4&shards=20&refresh=3), so the address is a share link.
 *
 * @param {{ combatType: 'character' | 'ship' }} props
 */
export default function FarmingCalculator({ combatType }) {
  const id = useId();
  const noun = combatType === 'ship' ? 'ship' : 'character';
  const Noun = combatType === 'ship' ? 'Ship' : 'Character';
  const page = combatType === 'ship' ? 'ships' : 'characters';

  const { unitKey = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [starsParam, setStars] = useQueryState('stars');
  const [shards, setShards] = useQueryState('shards');
  const [refreshes, setRefreshes] = useQueryState('refresh');
  const [filters, setFilters] = useState(NO_FILTERS);

  const candidate = ALL_UNITS.get(unitKey);
  const unit = candidate?.combatType === combatType ? candidate : undefined;
  const stars = STAR_OPTIONS.includes(starsParam) ? starsParam : '';

  const allOfType = UNITS[combatType];
  const matches = useMemo(() => filterUnits(allOfType, filters), [allOfType, filters]);
  const filtering = Object.values(filters).some(Boolean);
  // Keep the chosen unit in the list even when the filters would hide it.
  const options = unit && !matches.includes(unit) ? [unit, ...matches] : matches;
  const roleOptions = ROLE_OPTIONS.filter((role) => !role.combatType || role.combatType === combatType);

  const setFilter = (name) => (event) => setFilters((previous) => ({ ...previous, [name]: event.target.value }));
  const chooseUnit = (key) =>
    navigate({ pathname: key ? `/${page}/${key}` : `/${page}`, search: location.search }, { replace: true });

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
      <div className={styles.filters} role="search">
        <div className={styles.searchBox}>
          <label htmlFor={`${id}-search`}>Search {noun}s</label>
          <input
            id={`${id}-search`}
            type="search"
            autoComplete="off"
            placeholder="e.g. vader"
            value={filters.query}
            onChange={setFilter('query')}
          />
        </div>
        <div>
          <label htmlFor={`${id}-side`}>Side</label>
          <select id={`${id}-side`} value={filters.side} onChange={setFilter('side')}>
            <option value="">Any</option>
            {SIDE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-role`}>Role</label>
          <select id={`${id}-role`} value={filters.role} onChange={setFilter('role')}>
            <option value="">Any</option>
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-source`}>Farm from</label>
          <select id={`${id}-source`} value={filters.source} onChange={setFilter('source')}>
            <option value="">Anywhere</option>
            {SOURCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {filtering && (
        <p className={styles.matchCount} aria-live="polite">
          {matches.length} of {allOfType.length} {noun}s match.{' '}
          <button type="button" className={styles.linkButton} onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </button>
        </p>
      )}
      {filters.query && matches.length > 0 && matches.length <= QUICK_PICKS && (
        <ul className={styles.quickPicks} aria-label={`Matching ${noun}s`}>
          {matches.map((match) => (
            <li key={match.key}>
              <button
                type="button"
                className={styles.chip}
                aria-pressed={match === unit}
                onClick={() => chooseUnit(match.key)}
              >
                {match.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p>
        <label htmlFor={`${id}-unit`}>Choose a {noun}:</label>
      </p>
      <div className={styles.field}>
        <select id={`${id}-unit`} value={unit?.key ?? ''} onChange={(event) => chooseUnit(event.target.value)}>
          <option value="">{matches.length ? 'choose' : `no ${noun}s match`}</option>
          {options.map((option) => (
            <option key={option.key} value={option.key}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
      {unitKey && !unit && (
        <p className={styles.hint}>
          This link names a {noun} we don&apos;t know (&quot;{unitKey}&quot;). It may have been renamed: choose it from
          the list.
        </p>
      )}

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
      {battles !== null && unit?.nodes.length > 0 && <p>Total battles: {battles} a day per node</p>}

      <div className={styles.result} aria-live="polite">
        {unit && (
          <>
            <p>
              {Noun}: {unit.name}
            </p>
            <p>Location: {locationText(unit) || 'unknown'}</p>
            {unit.formerNodes.length > 0 && (
              <p className={styles.hint}>
                No longer on any energy node. It used to drop from {unit.formerNodes.join(' and ')}.
              </p>
            )}
            <p className={styles.hint}>
              Energy nodes from game data: {formatDate(meta.dataUpdated)} · Store info checked:{' '}
              {unit.storeInfoChecked ? formatDate(unit.storeInfoChecked) : 'not yet'}
            </p>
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
        {result && (
          <ShareButton key={location.pathname + location.search} title={`${unit.name}: days to 7 stars`} />
        )}
      </div>
    </>
  );
}
