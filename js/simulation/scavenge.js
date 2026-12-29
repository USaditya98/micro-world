import { CARRION } from '../data/scavengers.js';
import { SOIL } from '../data/soil.js';
import { SPECIES } from '../data/species.js';
import { cellAt, distance, isWet } from '../world/grid.js';
import { approach } from './movement.js';
import { clamp } from './needs.js';
import { bodyOf } from './soil.js';
import { seasonOf } from './weather.js';

// Something still worth eating.
const isMeal = (body) => !body.alive && body.remains > bodyOf(body) * 0.25;

// A hungry fox or wolf looks for a body instead of prey. Returns true when it spent its turn on one.
export function scavenge(ctx, animal) {
  const { world } = ctx;
  const species = SPECIES[animal.speciesId];
  if (species.flies) return false;
  if (animal.hunger < CARRION.starving && seasonOf(world.clock.day, world).id !== 'winter') return false;
  const reach = species.perception * CARRION.smell;
  let body = null;
  for (const other of world.organisms) {
    if (!isMeal(other)) continue;
    const d = distance(animal, other);
    if (d <= reach && (!body || d < distance(animal, body))) body = other;
  }
  if (!body) return false;
  animal.state = 'search_food';
  if (!approach(world, animal, body, species.speed, reach * 2)) return animal.trail.length > 1;
  // The same food for the same meat as from a fresh catch.
  const rabbit = SPECIES.rabbit.body * (1 - SOIL.leftovers);
  const bite = Math.min(body.remains, rabbit / CARRION.bites, (animal.hunger / species.hungerPerPrey) * rabbit);
  body.remains -= bite;
  animal.hunger = clamp(animal.hunger - (bite / rabbit) * species.hungerPerPrey);
  animal.state = 'eat';
  animal.path = [];
  ctx.report('scavenged', bite);
  return true;
}

// Crows gather on bodies by day. What they eat falls elsewhere as droppings.
// body.crows is how many are on it now, and is only there while some are.
export function updateCrows(world, report = () => {}) {
  const { clock, weather } = world;
  const out = clock.hour >= CARRION.from && clock.hour < CARRION.until && weather.rain < 0.4 && weather.type !== 'storm' && weather.type !== 'blizzard' && !world.fire;
  let free = CARRION.all;
  for (const body of world.organisms) {
    if (body.alive) continue;
    const cell = cellAt(world, body.x, body.y);
    const scared = () => world.organisms.some((o) => o.alive && SPECIES[o.speciesId].diet.prey.length && !SPECIES[o.speciesId].flies && distance(o, body) <= 1);
    if (!out || free <= 0 || !cell || isWet(world, cell) || body.deadFor < CARRION.found || !isMeal(body) || scared()) {
      delete body.crows;
      continue;
    }
    // One lands first, and others see it.
    body.crows = Math.min(CARRION.each, free, (body.crows ?? 0) + 1);
    free -= body.crows;
    const eaten = Math.min(body.remains, bodyOf(body) * CARRION.eats * body.crows);
    body.remains -= eaten;
    const turn = clock.tick * 2.4 + body.x, away = 2 + (clock.tick % (CARRION.carried - 1));
    const to = cellAt(world, body.x + Math.round(Math.cos(turn) * away), body.y + Math.round(Math.sin(turn) * away)) ?? cell;
    to.litter += eaten;
    report('crows', eaten);
  }
}
