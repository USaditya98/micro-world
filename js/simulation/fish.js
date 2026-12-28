import { biomeOf, felt } from '../data/biomes.js';
import { FISH, FISH_BODY } from '../data/fish.js';
import { cellAt, distance, inBounds, index, inside, lakesOf } from '../world/grid.js';
import { lakeConditions } from './water.js';

const clamp = (v) => Math.min(100, Math.max(0, v));
const BREEDING_HOUR = 7;
const SCHOOL_HOURS = 7;

export function createFish(world, rng, speciesId, { x, y }, age = 0) {
  return {
    id: `${speciesId}_${world.nextId++}`,
    speciesId,
    x,
    y,
    age,
    lifespan: Math.round(FISH[speciesId].lifespan * (0.8 + rng.next() * 0.4)),
    health: 100,
    hunger: rng.int(5, 30),
    state: 'swim',
    goal: null,
    breedingRest: 0,
    trail: [{ x, y }],
    alive: true,
    cause: null,
    deadFor: 0,
  };
}

export const countFish = (world) => world.fish.reduce((n, fish) => n + (fish.alive ? 1 : 0), 0);
export const lakeAt = (world, x, y) => {
  if (!cellAt(world, x, y)) return null;
  const { lakes, lakeOf } = lakesOf(world);
  return lakes[lakeOf[index(world, x, y)]] ?? null;
};
const placeOf = (world, i) => ({ x: i % world.size, y: Math.floor(i / world.size) });

// The most of one species that a lake can hold.
export const roomFor = (lake, species) => (lake.cells.length < species.smallestLake * 0.6 ? 0
  : Math.max(FISH_BODY.smallestFamily, Math.floor(lake.cells.length / species.space)));

// Puts a starting population into every lake that is big enough. suits limits it
// to part of the map.
export function stockFish(world, rng, suits = () => true) {
  for (const lake of lakesOf(world).lakes) {
    const cells = lake.cells.filter((i) => suits(placeOf(world, i)));
    for (const species of biomeOf(world).fish.map((id) => FISH[id])) {
      if (lake.cells.length < species.smallestLake || !cells.length) continue;
      const count = Math.max(2, Math.round((cells.length / species.space) * 0.6));
      for (let n = 0; n < count; n++) {
        // All ages, so that they do not all grow old together.
        const age = Math.floor(species.maturity * 0.5 + rng.next() * species.lifespan * 0.5);
        world.fish.push(createFish(world, rng, species.id, placeOf(world, cells[rng.int(0, cells.length - 1)]), age));
      }
    }
  }
}

function die(fish, cause) {
  Object.assign(fish, { alive: false, state: 'dead', cause, goal: null });
}

export function updateFish(world, rng, report = () => {}) {
  const before = new Set(world.fish.filter((fish) => fish.alive));
  const groups = new Map();
  for (const fish of world.fish) {
    fish.trail = [{ x: fish.x, y: fish.y }];
    let lake = lakeAt(world, fish.x, fish.y);
    if (!lake && fish.alive) {
      // The water drew back. A fish close to what is left makes it there.
      const refuge = nearestWater(world, fish, 3);
      if (refuge) {
        moveTo(fish, refuge);
        lake = lakeAt(world, fish.x, fish.y);
      } else die(fish, 'stranded');
    }
    if (!lake || !fish.alive) continue;
    if (!groups.has(lake)) groups.set(lake, []);
    groups.get(lake).push(fish);
  }

  for (const [lake, shoal] of groups) {
    const water = lakeConditions(world, lake, shoal.length);
    const group = { world, rng, lake, shoal, water, school: schoolGoal(world, lake), report };
    for (const fish of shoal) {
      if (!fish.alive) continue;
      live(group, fish);
      if (fish.alive) behave(group, fish);
    }
    if (world.clock.hour === BREEDING_HOUR) breed(group);
  }

  for (const fish of world.fish) {
    if (fish.alive) {
      if (!before.has(fish)) report(`birth:${fish.speciesId}`);
      continue;
    }
    if (before.has(fish)) {
      report(`death:${fish.speciesId}`);
      report(`cause:${fish.cause}`);
    }
    fish.deadFor += 1;
    // What is left feeds decomposers, and through them the waterweed.
    const cell = cellAt(world, fish.x, fish.y);
    if (cell && (fish.deadFor > FISH_BODY.floats || fish.cause in FISH)) cell.litter += FISH[fish.speciesId].body;
  }
  world.fish = world.fish.filter((fish) => fish.alive || (fish.deadFor <= FISH_BODY.floats && !(fish.cause in FISH)));
}

function live({ world, water }, fish) {
  const species = FISH[fish.speciesId];
  fish.age += 1;
  if (fish.breedingRest > 0) fish.breedingRest -= 1;
  fish.hunger = clamp(fish.hunger + species.hungerRate * (fish.state === 'rest' ? 0.5 : 1) * (felt(world, water.temperature) < FISH_BODY.sluggishBelow ? FISH_BODY.sluggishHunger : 1));
  cellAt(world, fish.x, fish.y).litter += FISH_BODY.waste;

  const missing = Math.max(0, species.oxygen - water.oxygen);
  const tooHot = felt(world, water.temperature) > species.warmest;
  const harm = missing * FISH_BODY.gasping + (tooHot ? FISH_BODY.heatDamage : 0) + (fish.hunger >= 100 ? FISH_BODY.starveDamage : 0);
  fish.health = clamp(fish.health + (harm > 0 ? -harm : FISH_BODY.healRate));
  if (fish.health <= 0) die(fish, missing > 0 ? 'oxygen' : tooHot ? 'heat' : 'hunger');
  else if (fish.age >= fish.lifespan) die(fish, 'age');
}

function behave(group, fish) {
  const { world, rng, shoal } = group;
  const species = FISH[fish.speciesId];
  const { hour } = world.clock;

  if (species.fleeSpeed) {
    const hunter = shoal.find((o) => o.alive && o.state === 'hunt' && distance(o, fish) <= 2);
    if (hunter) return flee(group, fish, hunter, species.fleeSpeed);
  }
  if (species.prey && fish.hunger >= FISH_BODY.hungryAt && hunt(group, fish, species)) return undefined;
  if (!species.prey && (fish.hunger >= FISH_BODY.hungryAt || (fish.state === 'eat' && fish.hunger > 10)) && graze(group, fish, species)) return undefined;

  // Fish hang still for much of the night, and now and then by day.
  if (rng.next() < (hour >= 21 || hour < 5 ? 0.75 : 0.12)) {
    fish.state = 'rest';
    return undefined;
  }
  fish.state = species.schools ? 'school' : 'swim';
  if (species.schools) {
    // The school shares a goal, but each fish keeps its own place in it.
    fish.goal = { x: group.school.x + rng.int(-2, 2), y: group.school.y + rng.int(-2, 2) };
  } else if (!fish.goal || distance(fish, fish.goal) === 0) fish.goal = randomPlace(group);
  if (!swim(group, fish, fish.goal, species.speed)) fish.goal = null;
  return undefined;
}

const randomPlace = ({ world, lake, rng }) => placeOf(world, lake.cells[rng.int(0, lake.cells.length - 1)]);

// Every few hours the school picks somewhere new to go.
function schoolGoal(world, lake) {
  const turn = Math.floor(world.clock.tick / SCHOOL_HOURS);
  return placeOf(world, lake.cells[(turn * 7919 + lake.cells[0] * 31) % lake.cells.length]);
}

function moveTo(fish, { x, y }) {
  fish.x = x;
  fish.y = y;
  fish.trail.push({ x, y });
}

// Swims towards a goal one cell at a time without ever leaving the lake.
function swim({ world, lake }, fish, goal, speed) {
  const { lakeOf } = lakesOf(world);
  let moved = false;
  for (let n = 0; n < speed; n++) {
    let best = null;
    let bestScore = Math.hypot(goal.x - fish.x, goal.y - fish.y);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = fish.x + dx, y = fish.y + dy;
        if (!inBounds(world, x, y) || lakeOf[index(world, x, y)] !== lake.id) continue;
        // No cutting across the corner of a bank.
        if (dx && dy && (lakeOf[index(world, x, fish.y)] !== lake.id || lakeOf[index(world, fish.x, y)] !== lake.id)) continue;
        const score = Math.hypot(goal.x - x, goal.y - y);
        if (score < bestScore - 1e-9) { best = { x, y }; bestScore = score; }
      }
    }
    if (!best) break;
    moveTo(fish, best);
    moved = true;
  }
  return moved;
}

function flee(group, fish, hunter, speed) {
  fish.state = 'flee';
  swim(group, fish, { x: fish.x + (fish.x - hunter.x || 1) * 6, y: fish.y + (fish.y - hunter.y || 1) * 6 }, speed);
}

function hunt(group, fish, species) {
  let prey = null;
  for (const other of group.shoal) {
    if (!other.alive || other.speciesId !== species.prey) continue;
    const d = distance(fish, other);
    if (d <= species.sight && (!prey || d < distance(fish, prey))) prey = other;
  }
  if (!prey) return false;
  fish.state = 'hunt';
  if (distance(fish, prey) > 1) swim(group, fish, prey, species.huntSpeed);
  const cover = cellAt(group.world, prey.x, prey.y).algae * FISH_BODY.weedCover;
  if (distance(fish, prey) <= 1 && group.rng.next() < species.catchChance * (1 - cover)) {
    die(prey, fish.speciesId);
    fish.hunger = clamp(fish.hunger - species.hungerPerPrey);
    fish.state = 'eat';
  }
  return true;
}

function graze(group, fish, species) {
  const { world, lake } = group;
  const here = cellAt(world, fish.x, fish.y);
  if (here.algae >= 0.15) {
    const bite = Math.min(species.bite, here.algae - 0.03);
    here.algae -= bite;
    group.report('weedEaten', bite);
    fish.hunger = clamp(fish.hunger - bite * species.hungerPerAlgae);
    fish.state = 'eat';
    return true;
  }
  let best = null, bestScore = 0.1;
  const { lakeOf } = lakesOf(world);
  for (let y = fish.y - 4; y <= fish.y + 4; y++) {
    for (let x = fish.x - 4; x <= fish.x + 4; x++) {
      const cell = cellAt(world, x, y);
      if (!cell || lakeOf[index(world, x, y)] !== lake.id) continue;
      const score = cell.algae - Math.hypot(x - fish.x, y - fish.y) * 0.05;
      if (score > bestScore) { best = { x, y }; bestScore = score; }
    }
  }
  if (!best) return false;
  fish.state = 'forage';
  return swim(group, fish, best, species.speed + 1);
}

function breed({ world, rng, lake, shoal, water }) {
  const [coldest, warmest] = FISH_BODY.breedingTemperature;
  const temperature = felt(world, water.temperature);
  if (temperature < coldest || temperature > warmest) return;
  for (const species of biomeOf(world).fish.map((id) => FISH[id])) {
    const kin = shoal.filter((fish) => fish.alive && fish.speciesId === species.id);
    let room = roomFor(lake, species) - kin.length;
    if (water.oxygen < species.oxygen + 8) continue;
    if (kin.length === 1 && room > 0 && rng.next() < FISH_BODY.arrivalChance) {
      const door = lake.cells.find((i) => { const { x, y } = placeOf(world, i); return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inside(world, x + dx, y + dy)); });
      if (door !== undefined) world.fish.push(createFish(world, rng, species.id, placeOf(world, door), species.maturity));
    }
    // Predators only multiply while there is plenty to eat.
    if (species.prey && shoal.filter((fish) => fish.alive && fish.speciesId === species.prey).length < kin.length * species.preyPerPredator) continue;
    const ready = kin.filter((fish) => fish.age >= species.maturity && fish.breedingRest === 0 && fish.health > 70 && fish.hunger < 70);
    for (let i = 0; i + 1 < ready.length && room > 0; i += 2) {
      if (rng.next() > FISH_BODY.breedingChance) continue;
      const parent = ready[i];
      parent.breedingRest = species.breedingRest;
      ready[i + 1].breedingRest = Math.round(species.breedingRest / 2);
      for (let n = Math.min(room, rng.int(...species.brood)); n > 0; n--) {
        world.fish.push(createFish(world, rng, species.id, parent));
        room -= 1;
      }
    }
  }
}

// The closest water within reach, for a fish that has to move.
export function nearestWater(world, from, reach = Infinity) {
  let best = null, bestDistance = reach + 0.01;
  for (const { cells } of lakesOf(world).lakes) {
    for (const i of cells) {
      const place = placeOf(world, i);
      const d = Math.hypot(place.x - from.x, place.y - from.y);
      if (d < bestDistance) { best = place; bestDistance = d; }
    }
  }
  return best;
}
