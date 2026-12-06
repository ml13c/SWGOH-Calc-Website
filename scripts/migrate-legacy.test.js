import { describe, expect, it } from 'vitest';
import { fixMojibake } from './migrate-legacy.js';

describe('fixMojibake', () => {
  it('turns CP437-garbled UTF-8 back into the right characters', () => {
    expect(fixMojibake('Chirrut ├Ämwe')).toBe('Chirrut Îmwe');
    expect(fixMojibake('Padm├⌐ Amidala')).toBe('Padmé Amidala');
  });

  it('leaves clean text alone', () => {
    expect(fixMojibake('Darth Vader')).toBe('Darth Vader');
    expect(fixMojibake('Chirrut Îmwe')).toBe('Chirrut Îmwe');
    expect(fixMojibake("Mara Jade, The Emperor's Hand")).toBe("Mara Jade, The Emperor's Hand");
  });
});
