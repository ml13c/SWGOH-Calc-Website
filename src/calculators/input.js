/**
 * Turn a form value into a whole number, or null when there is nothing usable yet.
 * Blank, negative, decimal or non-numeric input all give null, so calculators never
 * see NaN.
 *
 * @param {string | number | null | undefined} value
 * @returns {number | null}
 */
export function parseWholeNumber(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const number = Number(text);
  return Number.isSafeInteger(number) ? number : null;
}

/**
 * @param {unknown} value
 * @returns {value is number}
 */
export function isWholeNumber(value) {
  return Number.isSafeInteger(value) && /** @type {number} */ (value) >= 0;
}
