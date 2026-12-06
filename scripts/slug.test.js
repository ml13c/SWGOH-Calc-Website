import { describe, expect, it } from 'vitest';
import { unitSlug } from './slug.js';

describe('unitSlug', () => {
  it.each([
    ['Darth Vader', 'darth-vader'],
    ['Chirrut Îmwe', 'chirrut-imwe'],
    ['Padmé Amidala', 'padme-amidala'],
    ["Anakin's Eta-2 Starfighter", 'anakins-eta-2-starfighter'],
    ['CC-2224 "Cody"', 'cc-2224-cody'],
    ['Garazeb "Zeb" Orrelios', 'garazeb-zeb-orrelios'],
    ['Rey (Jedi Training)', 'rey-jedi-training'],
    ["Mara Jade, The Emperor's Hand", 'mara-jade-the-emperors-hand'],
    ['Threepio & Chewie', 'threepio-chewie'],
    ['Clone Sergeant - Phase I', 'clone-sergeant-phase-i'],
    ["URoRRuR'R'R", 'urorrurrr'],
    ['0-0-0', '0-0-0'],
  ])('%s -> %s', (name, slug) => {
    expect(unitSlug(name)).toBe(slug);
  });
});
