import { BIOMES, HOME } from '../data/biomes.js';
import { CAUSES } from '../data/causes.js';
import { withArticle } from '../data/natives.js';
import { NESTS } from '../data/nests.js';
import { SPECIES } from '../data/species.js';
import { seasonAt, yearDays } from '../simulation/calendar.js';
import { seeks } from '../simulation/hunting.js';
import { isBuilt, isDependent, nestOf } from '../simulation/nests.js';
import { isAdult } from '../simulation/organism.js';
import { fatherOf, generationOf, oldness, ownNumber } from '../simulation/traits.js';
import { distance } from '../world/grid.js';
import { METRES } from './field.js';

// The life of one animal that the player has given a name. It is kept as world.story and is
// written by comparing the world before and after each hour. The simulation never reads it.
const NAMES = ['Hazel', 'Bramble', 'Rowan', 'Juniper', 'Moss', 'Fern', 'Ash', 'Clover', 'Willow', 'Thistle', 'Maple', 'Pip', 'Sorrel', 'Heather', 'Flint', 'Ember', 'Robin', 'Wren', 'Acorn', 'Nettle', 'Poppy', 'Birch', 'Briar', 'Sage', 'Tansy', 'Dusk', 'River', 'Pebble', 'Misty', 'Cedar', 'Teasel', 'Basil', 'Aspen', 'Luna', 'Comet', 'Biscuit', 'Barley', 'Sunny', 'Echo', 'Skye'];
const GHATS = ['Kaveri', 'Malli', 'Neela', 'Chandan', 'Varsha', 'Tara', 'Surya', 'Mayura', 'Kiran', 'Vana', 'Meghna', 'Ila', 'Chinnu', 'Appu', 'Kavya', 'Bhadra', 'Tunga', 'Nila', 'Pavan', 'Sahya'];
const LONGEST = 18, EVENTS = 60;
// Below this health it may die, and above the other it is well again.
const WEAK = 35, WELL = 70;
// Hours between two flights that count as two escapes, and how near the hunter must be.
const APART = 6, NEAR = 9;
// Colder than this, the last season of a year is a real winter.
const WINTER = 5;

export const suggestName = (world, animal) => { const names = world.biome === 'ghats' ? GHATS : NAMES; return names[Math.floor(ownNumber(`name:${world.seed}:${animal.id}`) * names.length)]; };
export const cleanName = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, LONGEST).trim();

const placeOf = (story) => BIOMES[story.biome] ?? HOME;
const findIn = (world, id) => world.organisms.find((o) => o.id === id);
export const companionOf = (world) => (world?.story ? findIn(world, world.story.id) ?? null : null);

// Begins to follow an animal. Whoever was followed before must be put away first.
export function beginStory(world, animal, name) {
  const { day, tick } = world.clock, born = animal.age < 24;
  world.story = {
    id: animal.id, speciesId: animal.speciesId, sex: animal.sex, name: cleanName(name) || suggestName(world, animal),
    biome: world.biome ?? null, world: world.name, seed: world.seed ?? 0,
    from: day, since: tick, age: animal.age, generation: generationOf(animal),
    events: [], young: [], had: 0, grand: 0, mates: 0, escapes: 0, caught: 0, prey: [], walked: 0, winters: 0,
    grown: isAdult(animal), old: oldness(animal) > 0, weak: false, home: null, fled: -APART, ended: null,
  };
  const nest = nestOf(world, animal);
  if (isBuilt(nest)) world.story.home = nest.id;
  tell(world, born ? 'born' : 'met', { n: Math.floor(animal.age / 24) });
  return world.story;
}

function tell(world, type, more = {}) {
  const { story, clock } = world, event = { day: clock.day, season: seasonAt(clock).index, type, ...more };
  if (story.events.length >= EVENTS) story.events.splice(Math.max(1, story.events.findIndex((one) => one.type === 'young')), 1);
  story.events.push(event);
  return event;
}

const lineOf = (animal) => String(fatherOf(animal).genes.line);
const number = (id) => Number(id.slice(id.lastIndexOf('_') + 1));

// What has to be known before the hour, or null when nobody is followed.
export function watchStory(world) {
  const { story } = world;
  const one = companionOf(world);
  if (!one) return story ? { one: null } : null;
  // Who gives birth this hour, and what the young are to the one that is followed.
  let births = [];
  const due = world.organisms.filter((o) => o.pregnant === 1 && o.alive && o.speciesId === one.speciesId);
  if (due.length) {
    const own = lineOf(one), sons = new Set(world.organisms.filter((o) => o.sex === 'male' && story.young.includes(o.id)).map(lineOf));
    const father = (o) => (o.father?.genes?.line ? String(o.father.genes.line) : null);
    births = due.map((o) => ({ mother: o, as: o === one || (one.sex === 'male' && father(o) === own) ? 'young' : story.young.includes(o.id) || sons.has(father(o)) ? 'grand' : null })).filter(({ as }) => as);
  }
  const mother = isDependent(one) ? findIn(world, one.mother) : null;
  return { one, births, mother: mother?.alive ? mother : null, next: world.nextId, state: one.state, hunger: one.hunger, pregnant: one.pregnant, rest: one.breedingRest };
}

// The hunter that an animal runs from, the walker, or nothing.
function threatTo(world, one) {
  const { walker } = world;
  let near = null, least = NEAR + 1;
  for (const o of world.organisms) {
    if (!o.alive || !seeks(o.speciesId, one.speciesId)) continue;
    const far = distance(o, one);
    if (far < least) { near = o.speciesId; least = far; }
  }
  if (walker && distance(walker, one) < Math.min(least, NEAR)) return 'walker';
  return near ?? (world.fire ? 'fire' : null);
}

// Writes down what happened in the hour. Returns what is new, the last of it at the end.
export function writeStory(world, before) {
  const { story, clock } = world;
  if (!before || !story || story.ended) return [];
  const fresh = [], add = (type, more) => { fresh.push(tell(world, type, more)); };
  const end = (cause) => { story.ended = { day: clock.day, cause, age: before.one?.age ?? story.age }; add('end', { who: cause }); return fresh; };
  const { one } = before;
  // Taken away by hand, or moved to another forest.
  if (!one || (one.alive && !world.organisms.includes(one))) return end('left');

  story.walked += one.trail.slice(1).reduce((sum, at, i) => sum + Math.hypot(at.x - one.trail[i].x, at.y - one.trail[i].y), 0) * METRES;
  for (const { mother, as } of before.births) {
    const babies = [];
    for (let i = world.organisms.length - 1; i >= 0 && number(world.organisms[i].id) >= before.next; i--) {
      const o = world.organisms[i];
      if (o.age === 0 && o.speciesId === one.speciesId && o.x === mother.x && o.y === mother.y) babies.push(o.id);
    }
    if (!babies.length) continue;
    if (as === 'young') {
      add('young', { n: babies.length, first: !story.had });
      story.had += babies.length;
      story.young.push(...babies);
    } else {
      if (!story.grand) add('grand');
      story.grand += babies.length;
    }
  }
  if (!one.alive) return end(one.cause);

  if (!story.grown && isAdult(one)) { story.grown = true; add('grown'); }
  if (before.mother && !before.mother.alive) add('orphan', { who: before.mother.cause });
  const nest = nestOf(world, one);
  if (isBuilt(nest) && story.home !== nest.id) { if (story.home === null || story.grown) add('home', { again: story.home !== null }); story.home = nest.id; }
  // Males rest for a while after mating, and females carry young from then on.
  if (one.sex === 'male' ? !before.rest && one.breedingRest > 0 : !before.pregnant && one.pregnant > 0) { story.mates += 1; if (story.mates === 1) add('mate'); }

  if (one.state === 'flee' && before.state !== 'flee' && before.state !== 'hide') story.threat = threatTo(world, one);
  if (before.state === 'flee' && one.state !== 'flee' && story.threat) {
    const { threat } = story;
    delete story.threat;
    if (threat !== 'walker' && clock.tick - story.fled >= APART) {
      story.fled = clock.tick;
      if (threat === 'fire') add('fire');
      else { story.escapes += 1; if (story.escapes === 1) add('escape', { who: threat }); }
    }
  }
  if (one.state === 'eat' && one.hunger < before.hunger && SPECIES[one.speciesId].diet.prey.length) {
    const kill = world.events.slice(-12).find((o) => o.type === 'death' && o.cause === one.speciesId && (o.day - clock.day) * 24 + o.hour - clock.hour === -1 && distance(o, one) <= 1);
    if (kill) {
      story.caught += 1;
      if (!story.prey.includes(kill.speciesId)) { story.prey.push(kill.speciesId); add('catch', { who: kill.speciesId, first: story.caught === 1 }); }
    }
  }
  if (!story.weak && one.health < WEAK) { story.weak = true; add('weak', { who: one.thirst >= 100 ? 'thirst' : one.hunger >= 100 ? 'hunger' : world.weather.temperature > 20 ? 'hot' : 'cold' }); }
  if (story.weak && one.health > WELL) { story.weak = false; add('well'); }
  if (!story.old && oldness(one) > 0) { story.old = true; add('old'); }
  // The first hour of a season tells what came before it.
  if (clock.hour === 0) {
    const now = seasonAt(clock).index, was = seasonAt(clock, clock.day - 1).index;
    if (was === 3 && now !== was && placeOf(story).seasons[was].temperature < WINTER && clock.day - story.from >= 5) { story.winters += 1; add('winter', { was }); }
    if (clock.day - story.from === yearDays(clock)) add('year');
  }
  return fresh;
}

// Stops following. Returns the story as it is, for the book.
export function closeStory(world) {
  const { story } = world;
  if (!story) return null;
  if (!story.ended) {
    story.ended = { day: world.clock.day, cause: 'stopped', age: companionOf(world)?.age ?? story.age };
    tell(world, 'end', { who: 'stopped' });
  }
  const { young, fled, threat, weak, home, grown, old, ...rest } = story;
  delete world.story;
  // How many of its young are alive on the day it ends.
  return { ...rest, left: young.filter((id) => findIn(world, id)?.alive).length };
}

const days = (n) => (n === 1 ? '1 day' : `${n} days`);
const lower = (text) => text[0].toLowerCase() + text.slice(1);
const parent = ({ sex }) => (sex === 'female' ? 'mother' : 'father');

// An event in words, as they stand beside its day.
export function wordsOf(event, story) {
  const { type, n, who, first } = event, season = (i) => placeOf(story).seasons[i].name.toLowerCase();
  switch (type) {
    case 'born': return 'Was born, and you gave it a name.'.replace('it', story.sex === 'female' ? 'her' : 'him');
    case 'met': return `Met you, at the age of ${days(n)}.`;
    case 'grown': return 'Was fully grown.';
    case 'home': return `Moved into ${event.again ? 'another' : 'a'} ${lower(NESTS[story.speciesId]?.name ?? 'home')}.`;
    case 'mate': return 'Found a mate.';
    case 'young': return first ? `Became a ${parent(story)} of ${n}.` : `Had ${n} more young.`;
    case 'grand': return `Became a grand${parent(story)}.`;
    case 'escape': return `Escaped from ${withArticle(SPECIES[who].name)}.`;
    case 'fire': return 'Escaped from a wildfire.';
    case 'catch': return first ? `Made the first catch: ${withArticle(SPECIES[who].name)}.` : `Caught ${withArticle(SPECIES[who].name)} for the first time.`;
    case 'orphan': return 'Lost its mother.'.replace('its', story.sex === 'female' ? 'her' : 'his');
    case 'weak': return `Came close to dying of ${{ hot: 'heat' }[who] ?? who}.`;
    case 'well': return 'Was strong again.';
    case 'old': return 'Grew old.';
    case 'winter': return `Came through the ${season(event.was)}.`;
    case 'year': return 'Had lived beside you for a whole year.';
    case 'end': return who === 'left' ? 'Left this land.' : who === 'stopped' ? 'Went on without you.' : `${CAUSES[who] ?? 'Died'}.`;
    default: return '';
  }
}

// Worth telling the player at once, whatever they are doing.
export const isNews = ({ type, first }) => ['grown', 'mate', 'grand', 'orphan', 'weak', 'old', 'winter', 'end', 'fire'].includes(type) || Boolean(first);

const count = Number.isFinite;
export function isStory(story) {
  try {
    return typeof story.id === 'string' && Object.hasOwn(SPECIES, story.speciesId) && ['male', 'female'].includes(story.sex)
      && typeof story.name === 'string' && story.name.length > 0 && story.name.length <= LONGEST && typeof story.world === 'string'
      && (story.biome === null || Object.hasOwn(BIOMES, story.biome))
      && [story.seed, story.from, story.since, story.age, story.generation, story.had, story.grand, story.mates, story.escapes, story.caught, story.walked, story.winters].every(count)
      && (story.young === undefined || story.young.every((id) => typeof id === 'string')) && story.prey.every((id) => Object.hasOwn(SPECIES, id))
      && story.events.length > 0 && story.events.every((event) => count(event.day) && [0, 1, 2, 3].includes(event.season) && wordsOf(event, story).length > 0 && !wordsOf(event, story).includes('undefined'))
      && (story.ended === null || (count(story.ended.day) && count(story.ended.age) && typeof story.ended.cause === 'string'));
  } catch {
    return false;
  }
}

// The day it ended, and how old it was then.
export const ageOf = (story, one) => Math.floor((one?.age ?? story.ended?.age ?? story.age) / 24);
export const placeOfStory = (story) => placeOf(story).name;
