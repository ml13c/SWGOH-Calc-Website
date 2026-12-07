import { describe, expect, it, vi } from 'vitest';
import { shareLink } from './share.js';

const link = { url: 'https://example.test/#/characters/darth-vader?stars=4', title: 'Darth Vader' };

describe('shareLink', () => {
  it("uses the phone's share sheet on touch screens", async () => {
    const nav = { share: vi.fn().mockResolvedValue(undefined), clipboard: { writeText: vi.fn() } };
    expect(await shareLink(link, nav, true)).toBe('shared');
    expect(nav.share).toHaveBeenCalledWith({ title: 'Darth Vader', url: link.url });
    expect(nav.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('copies the link on desktops, even where a share sheet exists', async () => {
    const nav = { share: vi.fn(), clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } };
    expect(await shareLink(link, nav, false)).toBe('copied');
    expect(nav.share).not.toHaveBeenCalled();
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(link.url);
  });

  it('reports a cancelled share sheet, and falls back to copying if sharing is refused', async () => {
    const cancelled = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    expect(await shareLink(link, { share: vi.fn().mockRejectedValue(cancelled), clipboard: { writeText: vi.fn() } }, true)).toBe('cancelled');
    const refused = Object.assign(new Error('not allowed'), { name: 'NotAllowedError' });
    const nav = { share: vi.fn().mockRejectedValue(refused), clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } };
    expect(await shareLink(link, nav, true)).toBe('copied');
  });

  it('says so when it cannot copy either', async () => {
    expect(await shareLink(link, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } }, false)).toBe('failed');
    expect(await shareLink(link, {}, false)).toBe('failed');
  });
});
