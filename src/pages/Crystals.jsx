import { useLocation } from 'react-router';
import ShareButton from '../components/ShareButton.jsx';
import { calculateCrystals } from '../calculators/crystals.js';
import { parseWholeNumber } from '../calculators/input.js';
import rewards from '../data/rewards.json';
import styles from '../styles/Form.module.css';
import { useRememberedInputs } from '../remember.js';
import { useQueryState } from '../urlState.js';

const LEAGUE_ORDER = ['Carbonite', 'Bronzium', 'Chromium', 'Aurodium', 'Kyber'];
const LEAGUES = [
  ...LEAGUE_ORDER.filter((league) => league in rewards.gacLeagues),
  ...Object.keys(rewards.gacLeagues).filter((league) => !LEAGUE_ORDER.includes(league)),
];
const DIVISION_NAMES = ['I', 'II', 'III', 'IV', 'V'];
const TB_STARS = Array.from({ length: rewards.territoryBattle.maxStars }, (_, index) => String(index + 1));
const GAC_RANKS = Array.from({ length: rewards.gacWeekly.at(-1).toRank }, (_, index) => String(index + 1));

const number = new Intl.NumberFormat('en-US');

export default function Crystals() {
  // In the URL, so the address is a share link: #/crystals?fleet=12&tb=30&gac=2&league=Kyber&division=1
  // Values that don't fit the reward tables (an old or edited link) fall back to the defaults.
  useRememberedInputs('crystals');
  const location = useLocation();
  const [fleetRank, setFleetRank] = useQueryState('fleet');
  const [tbParam, setTbStars] = useQueryState('tb');
  const [gacParam, setGacRank] = useQueryState('gac', '1');
  const [leagueParam, setLeague] = useQueryState('league', LEAGUES[0]);
  const [divisionParam, setDivision] = useQueryState('division', '1');
  const tbStars = TB_STARS.includes(tbParam) ? tbParam : '';
  const gacRank = GAC_RANKS.includes(gacParam) ? gacParam : '1';
  const league = LEAGUES.includes(leagueParam) ? leagueParam : LEAGUES[0];
  const divisions = rewards.gacLeagues[league].map((row) => String(row.division));
  const division = divisions.includes(divisionParam) ? divisionParam : divisions[0];

  const fleetRankNumber = parseWholeNumber(fleetRank);
  const fleetRankInvalid = fleetRank.trim() !== '' && (fleetRankNumber === null || fleetRankNumber < 1);
  const result = fleetRankInvalid
    ? null
    : calculateCrystals({
        rewards,
        fleetRank: fleetRankNumber,
        tbStars: parseWholeNumber(tbStars),
        gacRank: parseWholeNumber(gacRank),
        league,
        division: parseWholeNumber(division),
      });

  return (
    <section className={styles.page}>
      <h4>Crystal Income</h4>
      <div className={styles.field}>
        <label htmlFor="fleet-rank">Enter Fleet Arena rank:</label>
        <input
          id="fleet-rank"
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          value={fleetRank}
          onChange={(event) => setFleetRank(event.target.value)}
        />
      </div>
      {fleetRankInvalid && <p className={styles.hint}>Enter a rank of 1 or more.</p>}

      <p>
        <label htmlFor="tb-stars">How many stars do you earn in {rewards.territoryBattle.name} (Territory Battle)?</label>
      </p>
      <div className={styles.field}>
        <select id="tb-stars" value={tbStars} onChange={(event) => setTbStars(event.target.value)}>
          <option value="" />
          {TB_STARS.map((stars) => (
            <option key={stars} value={stars}>
              {stars}
            </option>
          ))}
        </select>
      </div>

      <p>
        <label htmlFor="gac-rank">What rank do you end up in for GAC weekly matches (1-8)?</label>
      </p>
      <div className={styles.field}>
        <select id="gac-rank" value={gacRank} onChange={(event) => setGacRank(event.target.value)}>
          {GAC_RANKS.map((rank) => (
            <option key={rank} value={rank}>
              {rank}
            </option>
          ))}
        </select>
      </div>

      <p>
        <label htmlFor="gac-league">What league are you in?</label>
      </p>
      <div className={styles.field}>
        <select id="gac-league" value={league} onChange={(event) => setLeague(event.target.value)}>
          {LEAGUES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <p>
        <label htmlFor="gac-division">Division:</label>
      </p>
      <div className={styles.field}>
        <select id="gac-division" value={division} onChange={(event) => setDivision(event.target.value)}>
          {rewards.gacLeagues[league].map((row) => (
            <option key={row.division} value={String(row.division)}>
              {DIVISION_NAMES[row.division - 1] ?? row.division}
            </option>
          ))}
        </select>
      </div>

      {result && (
        <div className={styles.result} aria-live="polite">
          <p>GAC weekly match income (3x/month): {number.format(result.gacWeeklyMatch)}</p>
          <p>GAC round win/loss crystals (3x/month): {number.format(result.gacRoundBattles)}</p>
          <p>GAC daily crystals (30x/month): {number.format(result.gacDaily)}</p>
          <p>GAC championship rewards (1x/month): {number.format(result.gacChampionship)}</p>
          <p>Daily Fleet Arena crystals (30x/month): {number.format(result.fleetArenaDaily)}</p>
          <p>
            {rewards.territoryBattle.name} Territory Battle crystals (2x/month): {number.format(result.territoryBattle)}
          </p>
          <p>Daily activity crystals (30x/month): {number.format(result.dailyActivities)}</p>
          <p>
            Monthly crystal income: <strong>{number.format(result.monthly)}</strong>
          </p>
          <ShareButton key={location.search} title="Monthly crystal income" />
        </div>
      )}
    </section>
  );
}
