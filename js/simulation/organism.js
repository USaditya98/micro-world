import { SPECIES } from '../data/species.js';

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
export function populate(world, rng, places, speciesIds = Object.keys(SPECIES)) {
  for (const species of speciesIds.map((id) => SPECIES[id])) {
    for (let i = 0; i < species.startCount; i++) {
      const place = places[rng.int(0, places.length - 1)];
      const age = species.maturity + rng.int(0, Math.floor(species.lifespan * 0.3));
      world.organisms.push(createAnimal(world, rng, species.id, place, { sex: i % 2 ? 'male' : 'female', age }));
    }
  }
}

// Counts for the top bar and graphs, with all fish as one number.
export const census = (world) => ({ ...countPopulation(world), fish: world.fish?.filter((o) => o.alive).length ?? 0 });

export function countPopulation(world) {
  const counts = Object.fromEntries(Object.keys(SPECIES).map((id) => [id, 0]));
  for (const animal of world.organisms) if (animal.alive) counts[animal.speciesId] += 1;
  return counts;
}
