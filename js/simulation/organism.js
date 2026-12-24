import { biomeOf } from '../data/biomes.js';
import { SPECIES } from '../data/species.js';
import { cellAt, isShore } from '../world/grid.js';
import { isSheltered } from './trees.js';

// The places in a list that suit a species, or all of them when none do.
export function placesFor(world, species, places) {
  const suits = {
    trees: ({ x, y }) => isSheltered(world, x, y),
    water: ({ x, y }) => isShore(world, x, y),
    heights: ({ x, y }) => cellAt(world, x, y).elevation > 2.6,
  }[species.startsNear];
  const found = suits ? places.filter(suits) : places;
  return found.length ? found : places;
}

export function createAnimal(world, rng, speciesId, place, { sex, age = 0, mother = null, nest = null }) {
  const species = SPECIES[speciesId];
  return {
    id: `${speciesId}_${world.nextId++}`,
    speciesId,
    sex,
    x: place.x,
    y: place.y,
    age,
    lifespan: Math.round(species.lifespan * (0.8 + rng.next() * 0.4)),
    health: 100,
    energy: 90,
    hunger: 20 + rng.int(0, 15),
    thirst: species.thirstRate ? 15 + rng.int(0, 15) : 0,
    state: 'idle',
    wait: rng.int(0, 2),
    path: [],
    trail: [{ x: place.x, y: place.y }],
    // The ids of its mother, while it still needs her, and of its home.
    mother,
    nest,
    pregnant: 0,
    breedingRest: 0,
    alive: true,
    cause: null,
    deadFor: 0,
    // Nutrients left in the body after death.
    remains: 0,
  };
}

export const isAdult = (animal) => animal.age >= SPECIES[animal.speciesId].maturity;

// Starting animals are young adults, evenly split by sex.
export function populate(world, rng, places, speciesIds = biomeOf(world).animals) {
  for (const species of speciesIds.map((id) => SPECIES[id])) {
    const suited = placesFor(world, species, places);
    for (let i = 0; i < species.startCount; i++) {
      const place = suited[rng.int(0, suited.length - 1)];
      const age = species.maturity + rng.int(0, Math.floor(species.lifespan * 0.3));
      world.organisms.push(createAnimal(world, rng, species.id, place, { sex: i % 2 ? 'male' : 'female', age }));
    }
  }
}

// Counts for the top bar and graphs, with all fish as one number.
export const census = (world) => ({ ...countPopulation(world), fish: world.fish?.filter((o) => o.alive).length ?? 0 });

export function countPopulation(world) {
  const counts = Object.fromEntries(biomeOf(world).animals.map((id) => [id, 0]));
  for (const animal of world.organisms) if (animal.alive) counts[animal.speciesId] = (counts[animal.speciesId] ?? 0) + 1;
  return counts;
}
