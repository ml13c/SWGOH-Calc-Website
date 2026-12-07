import { useEffect, useState } from 'react';
import styles from '../styles/Form.module.css';

// Portraits are small WebP files in public/portraits, added by the monthly update.
// manifest.json lists which units have one, so a missing portrait shows the placeholder
// straight away instead of a failed request. It's fetched once, only on pages that show portraits.
const BASE = import.meta.env.BASE_URL;
let portraitKeys = null;
let request = null;

function loadPortraitKeys() {
  request ??= fetch(`${BASE}portraits/manifest.json`)
    .then((response) => (response.ok ? response.json() : { units: {} }))
    .catch(() => ({ units: {} }))
    .then((manifest) => (portraitKeys = new Set(Object.keys(manifest.units ?? {}))));
  return request;
}

/**
 * A unit's portrait, loaded lazily; a plain circle with its initial if there's none.
 * Give it key={unit.key} so a failed image doesn't carry over to the next unit.
 *
 * @param {{ unit: { key: string, name: string }, size?: number }} props
 */
export default function Portrait({ unit, size = 40 }) {
  const [keys, setKeys] = useState(portraitKeys);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!keys) loadPortraitKeys().then(setKeys);
  }, [keys]);

  const box = { width: size, height: size };
  if (!keys || failed || !keys.has(unit.key)) {
    return (
      <span className={styles.portraitPlaceholder} style={{ ...box, fontSize: size * 0.45 }} aria-hidden="true">
        {keys ? unit.name.replace(/[^A-Za-z0-9]/g, '').charAt(0) : ''}
      </span>
    );
  }
  return (
    <img
      className={styles.portrait}
      src={`${BASE}portraits/${unit.key}.webp`}
      style={box}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      alt=""
      onError={() => setFailed(true)}
    />
  );
}
