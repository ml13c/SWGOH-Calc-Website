import { describe, expect, it } from 'vitest';
import { describeDataShape, describeLocalizationShape } from './sources.js';

describe('Comlink response shape notes', () => {
  it('names the /data shape', () => {
    expect(describeDataShape({ units: [], material: [] })).toBe('collections at the top level');
    expect(describeDataShape({ data: { units: [] } })).toBe('collections under "data"');
    expect(describeDataShape({ error: 'x' })).toBe('unexpected shape (keys: error)');
  });

  it('names the /localization shape', () => {
    expect(describeLocalizationShape({ 'Loc_ENG_US.txt': 'A|b' })).toBe('"Loc_ENG_US.txt" as KEY|value text');
    expect(describeLocalizationShape({ 'Loc_ENG_US.txt': { A: 'b' } })).toBe('"Loc_ENG_US.txt" as a key -> text map');
    expect(describeLocalizationShape({ A: 'b', C: 'd' })).toBe('flat key -> text map (2 keys)');
  });
});
