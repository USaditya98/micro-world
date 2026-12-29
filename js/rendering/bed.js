import { WATER_LEVEL } from '../config.js';

// How deep lakes look. The heights that are saved only say where the shore runs and how far
// a square lies below it; drawn, the bed falls away faster the further out it is, as in a
// real lake. The surface moves by the same measure, so the shoreline stays where the rules of
// the world have it, also when a drought lowers the water.
const SHELF = 0.08, FALLS = 4.5, BEND = 1.4;
export const deepened = (under) => (under > SHELF ? under + FALLS * (under - SHELF) ** BEND : under);
export const drawnHeight = (h) => (h < WATER_LEVEL ? WATER_LEVEL - deepened(WATER_LEVEL - h) : h);
export const drawnLevel = (level) => drawnHeight(WATER_LEVEL + level);
