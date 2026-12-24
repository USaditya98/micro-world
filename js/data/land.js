import { biomeOf } from './biomes.js';

// The shape of large worlds. Heights are in the same units as the water level,
// and distances in squares.
export const LAND = {
  // How far the mountains reach in from their side of the map.
  reach: 21,
  // Height of the foothills, and how much more the ridges and peaks add.
  foothills: 2.4,
  peaks: 7.2,
  // Ground steeper than this from corner to corner is bare cliff.
  cliff: 1.6,
  // Trees thin out above the first height and stop at the second.
  treesThin: 4.2,
  treeLine: 6.4,
  // Snow lies all year above this in summer, and lower in the other seasons.
  snowLine: 7.4,

  // The river from the mountains to a lake.
  river: {
    halfWidth: 1.15,
    depth: 0.17,
    // The river runs nearly level until it has this far to drop, then falls.
    fall: 1.15,
    slope: 0.012,
    bank: 0.55,
    fordEvery: 10,
    fordLength: 3,
  },
  // Share of trees that grow on the open grassland.
  grasslandTrees: 0.14,

  // What biomes change. See biomes.js.
  relief: 1,
  lakes: 0.125,
  moisture: 0,
  fertility: 0,
  trees: 1,
  grassland: 1,
  dunes: 0,
  woods: null,
};

export const landOf = (world) => ({ ...LAND, ...biomeOf(world).land });
