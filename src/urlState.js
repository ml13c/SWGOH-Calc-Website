// Calculator inputs live in the URL (e.g. #/relics?from=5&to=9&refresh=1), so the
// address of a page is a link to that exact calculation.
import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Like useState, but stored in the URL's query string. Updates replace the current
 * history entry, so typing doesn't fill the back button with every keystroke.
 *
 * @param {string} name      query parameter name
 * @param {string} [fallback]  value when the parameter is missing (left out of the URL)
 * @returns {[string, (value: string) => void]}
 */
export function useQueryState(name, fallback = '') {
  const [params, setParams] = useSearchParams();
  const value = params.get(name) ?? fallback;
  const setValue = useCallback(
    (next) =>
      setParams(
        (previous) => {
          const updated = new URLSearchParams(previous);
          if (next === '' || next === fallback) updated.delete(name);
          else updated.set(name, next);
          return updated;
        },
        { replace: true },
      ),
    [name, fallback, setParams],
  );
  return [value, setValue];
}
