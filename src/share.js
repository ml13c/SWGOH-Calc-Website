/**
 * Share a link: the phone's share sheet where there is one (touch screens), otherwise
 * copy it to the clipboard. Kept free of React and of globals so it can be tested.
 *
 * @param {{ url: string, title: string }} link
 * @param {{ share?: Function, clipboard?: { writeText: Function } }} nav  usually `navigator`
 * @param {boolean} touchScreen  usually matchMedia('(pointer: coarse)').matches
 * @returns {Promise<'shared' | 'copied' | 'cancelled' | 'failed'>}
 */
export async function shareLink({ url, title }, nav, touchScreen) {
  if (touchScreen && typeof nav.share === 'function') {
    try {
      await nav.share({ title, url });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
      // Share sheet not allowed here: fall back to copying.
    }
  }
  try {
    await nav.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
