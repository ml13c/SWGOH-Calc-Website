import { describe, expect, it } from 'vitest';
import { restorePath } from './remember.js';

describe('restorePath', () => {
  it('restores the saved inputs only when the page opens without any', () => {
    expect(restorePath('characters', '/characters', '/characters/darth-vader?stars=3')).toBe('/characters/darth-vader?stars=3');
    expect(restorePath('relics', '/relics', '/relics?from=5&to=9')).toBe('/relics?from=5&to=9');
  });

  it('lets a shared link win, and ignores nothing saved or a saved address for another page', () => {
    expect(restorePath('characters', '/characters/kix?stars=2', '/characters/darth-vader')).toBe(null);
    expect(restorePath('relics', '/relics?from=1', '/relics?from=5')).toBe(null);
    expect(restorePath('relics', '/relics', '')).toBe(null);
    expect(restorePath('relics', '/relics', '/relics')).toBe(null);
    expect(restorePath('ships', '/ships', '/shipsx?stars=1')).toBe(null);
    expect(restorePath('ships', '/ships', '/characters/kix')).toBe(null);
  });
});
