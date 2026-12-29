// Shown on the start screen. The same number is in service-worker.js.
export const RELEASE = 46;
export const SAVE_VERSION = 12;
export const WORLD_SIZE = 60;
// Worlds were this size before they had mountains. The start screen still is.
export const SMALL_WORLD = 40;
export const WATER_LEVEL = 0.6;

// One tick is one simulated hour. All ages, rates and durations are in hours.
export const STEP_MS = 1000;
export const MAX_FRAME_MS = 250;
export const SPEEDS = [0.25, 0.5, 1, 2, 5, 10];

export const AUTOSAVE_MS = 30_000;
export const MAX_EVENTS = 100;

// Population is sampled every few hours for the graph.
export const HISTORY_EVERY = 6;
export const MAX_HISTORY = 240;
