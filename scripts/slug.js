/**
 * Key for a unit, made from the name players see in the game, in the same style as
 * swgoh.gg page addresses:
 *
 *   "Darth Vader"                -> "darth-vader"
 *   "Chirrut Îmwe"               -> "chirrut-imwe"
 *   "Anakin's Eta-2 Starfighter" -> "anakins-eta-2-starfighter"
 *   'CC-2224 "Cody"'             -> "cc-2224-cody"
 *   "Rey (Jedi Training)"        -> "rey-jedi-training"
 *
 * Accents are dropped, apostrophes and quotes are removed (not turned into hyphens),
 * and every other run of non-letters/digits becomes one hyphen.
 * TODO(verify): checked against the examples above only; compare with swgoh.gg's `url`
 * field when the monthly update script lands.
 *
 * @param {string} name
 * @returns {string}
 */
export function unitSlug(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['"‘’“”]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
