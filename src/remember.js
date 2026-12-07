// Inputs are kept between visits: each calculator's address (which holds all its inputs,
// see urlState.js) is saved in localStorage, and opening the page with no inputs restores it.
// Nothing leaves the browser.
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

const PREFIX = 'swgoh-calc:';

/** @param {string} page e.g. 'characters' @returns {string} the saved address, or '' */
export function readSaved(page) {
  try {
    return localStorage.getItem(PREFIX + page) ?? '';
  } catch {
    return ''; // storage blocked (private mode, settings): just don't remember
  }
}

/** @param {string} page @param {string} path '' forgets it */
export function writeSaved(page, path) {
  try {
    if (path) localStorage.setItem(PREFIX + page, path);
    else localStorage.removeItem(PREFIX + page);
  } catch {
    // see readSaved
  }
}

/**
 * Where to go when a page opens: the saved address, but only if the page opened with no
 * inputs of its own (a shared link always wins) and the saved address belongs to the page.
 *
 * @param {string} page
 * @param {string} current  pathname + search
 * @param {string} saved
 * @returns {string | null}
 */
export function restorePath(page, current, saved) {
  const base = `/${page}`;
  if (current !== base || !saved || saved === base) return null;
  return saved.startsWith(`${base}/`) || saved.startsWith(`${base}?`) ? saved : null;
}

/** Restore the page's last inputs when it opens without any, and save them as they change. */
export function useRememberedInputs(page) {
  const location = useLocation();
  const navigate = useNavigate();
  const current = location.pathname + location.search;
  // Decided once, when the page opens.
  const [restore] = useState(() => restorePath(page, current, readSaved(page)));
  const pending = useRef(restore);

  useEffect(() => {
    const target = pending.current;
    pending.current = null;
    if (target && target !== current) {
      navigate(target, { replace: true }); // saved again once the address has changed
      return;
    }
    writeSaved(page, current === `/${page}` ? '' : current);
  }, [page, current, navigate]);
}
