/**
 * Exhaustive Lord of the Mysteries — Book 1 (Complete: Volumes 1–8, Chapters 1–1394).
 * STRICTLY Book 1 canon. ZERO Book 2 (Circle of Inevitability) information.
 */
import { LOTM_BOOK1_TEMPLATE } from './lotmBook1/template';
import { BOOK1_ARCS_AND_FOUNDATION_SCRIPT } from './lotmBook1/worldScript';
import { BOOK1_VOL1_TO_4_SCRIPT } from './lotmBook1/volumes1To4Script';
import { BOOK1_VOL5_TO_8_SCRIPT } from './lotmBook1/volumes5To8Script';
import { BOOK1_EXTENDED_LORE_SCRIPT } from './lotmBook1/extendedLoreScript';
import { buildLotmBook1Maps } from './lotmBook1/maps';

export { LOTM_BOOK1_TEMPLATE, buildLotmBook1Maps };

export const LOTM_BOOK1_SCRIPT = [
  BOOK1_ARCS_AND_FOUNDATION_SCRIPT.trim(),
  BOOK1_VOL1_TO_4_SCRIPT.trim(),
  BOOK1_VOL5_TO_8_SCRIPT.trim(),
  BOOK1_EXTENDED_LORE_SCRIPT.trim(),
].join('\n\n');
