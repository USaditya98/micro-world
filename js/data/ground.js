// Balancing values for the water deep in the ground, and for soil that is washed away.
// Both change slowly: over days and seasons, never within an hour.
export const GROUND = {
  // Groundwater runs from 0 to 1. It moves once in this many hours.
  every: 6,
  // Share of the rain sinking into a square that gets down to it: on bare ground, and what
  // plants, roots and dead leaves add by keeping the ground open.
  takes: 0.07,
  opened: 0.07,
  // Share that creeps downhill each time: anywhere, and more when steep.
  creeps: [0.006, 0.02],
  // Share that comes out into streams and lakes at the lowest places, and share lost everywhere.
  leaves: 0.05,
  lost: 0.006,
  // How full the ground is in an ordinary season. Streams then run as usual.
  usual: 0.55,

  // Springs: where the water of a whole slope comes together. They run from this level on, and
  // fully from the second.
  springs: 5,
  apart: 9,
  catchment: 14,
  runs: [0.5, 0.85],
  // How many squares the water trickles on.
  trickle: 14,
  shortest: 4,

  // The roots of a grown tree reach it, which only matters once the ground above is drier
  // than this. Seedlings and grass have to do without.
  dryBelow: 0.55,
  roots: 0.8,
  drinks: 0.004,

  // Streams: the share that comes from groundwater, and how strongly rain running off swells them.
  base: 0.8,
  swells: 0.06,
  highest: 1.8,
  lowest: 0.3,
  // Share of the way that they rise and fall in an hour.
  rising: 0.25,
  falling: 0.06,
};

export const EROSION = {
  // Soil on each square, where 1 is what nature put there. Hard rain on a bare, steep slope takes
  // this much in an hour.
  rate: 0.036,
  // Water that runs off, and how steep it has to be before it carries soil.
  from: 0.01,
  gentle: 0.03,
  steep: 0.22,
  least: 0.15,
  most: 1.4,
  // What holds the soil: a full cover of grass, the roots of a grown tree on it or beside it, and
  // dead leaves. Together this much holds all of it.
  grass: 0.6,
  tree: 0.6,
  beside: 0.16,
  leaves: 1.2,
  enough: 0.42,
  // Ground where next to no grass can grow is stony, and holds by itself.
  stony: 0.15,
  // Dead roots still hold for a while.
  dead: 0.5,
  // Share of the soil that settles on each square it is washed over: on flat land, and on a slope.
  settles: [0.6, 0.18],
  // How much of its natural fertility bare ground keeps without any soil.
  poorest: 0.3,
  // New soil forms each time groundwater moves, faster under plants.
  forms: 0.0006,

  // Mud in the water, from 0 to 1: what one square of lost soil adds, what running water stirs up
  // by itself, and the share that settles in an hour.
  mud: 0.32,
  stirs: 0.012,
  clears: 0.045,
  murky: 0.35,

  // Rivers wear away the outside of their bends and leave sand on the inside, each day.
  bank: 0.004,
  bend: 0.12,

  // The land itself takes a new shape once in this many days, and only when some place has moved
  // by more than step. depth: how far it sinks where all of the soil is gone.
  reshapes: 5,
  step: 0.035,
  depth: 0.3,
};
