// The birds that clean up dead animals. They come from beyond the land, so nothing counts them.
export const CARRION = {
  // Hours before they find a body, and the hours of day they feed.
  found: 4, from: 7, until: 18,
  // Birds on one body and on the whole land, and the share of a body each eats in an hour.
  each: 4, all: 12, eats: 0.012,
  // Droppings land this far away at most.
  carried: 7,
  // Hunters on foot turn to bodies when this hungry, and in winter as soon as they are hungry.
  starving: 72,
  // How many times further than prey a body can be smelled. bites: hours to eat what a rabbit gives.
  smell: 1.5, bites: 2,
};

const CROW = { name: 'Crows', coat: '#1d1f26', wing: '#14161b', head: '#1d1f26', beak: '#2c2b2b', size: 0.85 };
const VULTURE = { name: 'Vultures', coat: '#5a4633', wing: '#352a20', head: '#c79a86', beak: '#4c443c', size: 1.3 };
const RAVEN = { ...CROW, name: 'Ravens', size: 1 };
const BIRDS = { ghats: VULTURE, savanna: VULTURE, amazon: { ...VULTURE, coat: '#1f1e20', wing: '#161517', head: '#4b4a4d' }, himalaya: VULTURE, desert: VULTURE, tundra: RAVEN };
export const scavengersOf = (world) => BIRDS[world.biome] ?? CROW;
