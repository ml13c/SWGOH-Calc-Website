import { useState } from 'react';
import { shareLink } from '../share.js';
import styles from '../styles/Form.module.css';

const MESSAGES = {
  copied: 'Link copied. Paste it anywhere to share this calculation.',
  shared: '',
  cancelled: '',
  failed: "Couldn't copy automatically. Copy this link:",
};

/**
 * "Share this calculation": the current page address already holds every input.
 * @param {{ title: string }} props  what the shared link is about, e.g. "Darth Vader to 7 stars"
 */
export default function ShareButton({ title }) {
  const [status, setStatus] = useState(null);

  async function onClick() {
    const touchScreen = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    setStatus(await shareLink({ url: window.location.href, title }, navigator, touchScreen));
  }

  return (
    <div className={styles.share}>
      <button type="button" className={styles.button} onClick={onClick}>
        Share this calculation
      </button>
      <p className={styles.hint} role="status">
        {status && MESSAGES[status]}
      </p>
      {status === 'failed' && (
        <input
          className={styles.shareUrl}
          readOnly
          aria-label="Link to this calculation"
          value={window.location.href}
          onFocus={(event) => event.target.select()}
        />
      )}
    </div>
  );
}
