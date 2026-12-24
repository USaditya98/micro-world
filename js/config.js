export const SAVE_VERSION = 3;
export const WORLD_SIZE = 40;
export const WATER_LEVEL = 0.6;

// One tick is one simulated hour. All ages, rates and durations are in hours.
export const STEP_MS = 1000;
export const MAX_FRAME_MS = 250;
export const SPEEDS = [1, 2, 5, 10];

export const AUTOSAVE_MS = 30_000;
export const MAX_EVENTS = 100;

// Population is sampled every few hours for the graph.
export const HISTORY_EVERY = 6;
export const MAX_HISTORY = 240;

// How long a dead animal stays visible.
export const REMAINS_HOURS = 12;
