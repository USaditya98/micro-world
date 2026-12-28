import { scavengersOf } from '../data/scavengers.js';
import { generationOf, isPure, natureOf, oldness } from '../simulation/traits.js';
import { HEREDITY, TRAITS } from '../data/traits.js';
import { FISH } from '../data/fish.js';
import { NESTS } from '../data/nests.js';
import { withArticle } from '../data/natives.js';
import { SPECIES } from '../data/species.js';
import { isBuilt, nestOf } from '../simulation/nests.js';
import { isAdult } from '../simulation/organism.js';
import { bodyOf } from '../simulation/soil.js';

const $ = (id) => document.getElementById(id);
const STATES = {
  idle: 'Looking around',
  wander: 'Exploring',
  search_food: 'Looking for food',
  search_water: 'Heading to water',
  eat: 'Eating',
  drink: 'Drinking',
  eat_snow: 'Eating snow',
  seek_mate: 'Looking for a mate',
  flee: 'Running from danger',
  hunt: 'Hunting',
  stalk: 'Creeping up on its prey',
  protect: 'Protecting its young',
  startled: 'Startled by a loud noise',
  alert: 'Alert, watching for danger',
  play: 'Playing',
  rest: 'Resting',
  sleep: 'Sleeping',
  go_home: 'Going home',
  build: 'Building a home',
  hide: 'Hiding at home',
  nurse: 'Being fed by its mother',
  feed_young: 'Going to feed its young',
  follow: 'Following its mother',
  guard: 'Chasing off a rival',
  shelter: 'Looking for shelter',
  roost: 'Flying to a tree to sleep',
  swim: 'Swimming',
  school: 'Swimming with the school',
  forage: 'Looking for waterweed',
};
const CAUSES = {
  hunger: 'Died of hunger',
  thirst: 'Died of thirst',
  age: 'Died of old age',
  fox: 'Caught by a fox',
  owl: 'Caught by an owl',
  wolf: 'Caught by a wolf',
  oxygen: 'Died from too little oxygen',
  heat: 'Died because the water was too warm',
  cold: 'Died of cold',
  fire: 'Died in a wildfire',
  sick: 'Fell ill because its kind was too crowded',
  storm: 'Died in a great storm',
  hot: 'Died of heat',
  stranded: 'Stranded when the water drew back',
};
for (const { id, name, diet } of Object.values(SPECIES)) if (diet.prey.length) CAUSES[id] ??= `Caught by ${withArticle(name)}`;
for (const { id, name, prey } of Object.values(FISH)) if (prey) CAUSES[id] ??= `Eaten by ${withArticle(name)}`;

const inDays = (hours) => {
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
};

function showStats(animal, keys) {
  for (const key of ['health', 'energy', 'hunger', 'thirst']) {
    const shown = keys.includes(key);
    for (const node of [$(`${key}-label`), $(key), $(`${key}-value`)]) node.hidden = !shown;
    if (!shown) continue;
    const value = Math.round(animal[key]);
    $(key).setAttribute('aria-valuenow', value);
    $(key).firstElementChild.style.width = `${value}%`;
    $(`${key}-value`).textContent = value;
  }
}

// What it was born with. Only rebuilt for another animal.
let traitsOf = null;
function showTraits(animal) {
  if (traitsOf === animal) return;
  traitsOf = animal;
  const { traits = [], size = 0.5, shade = 0.5, inbreeding = 0 } = animal ? natureOf(animal) : {};
  const looks = animal ? [size > 0.7 && 'large', size < 0.3 && 'small', shade > 0.7 && 'pale', shade < 0.3 && 'dark'].filter(Boolean).join(' and ') : '';
  const row = (name, text) => {
    const item = document.createElement('li'), strong = document.createElement('strong');
    strong.textContent = name;
    item.append(strong, ` ${text}`);
    return item;
  };
  $('traits').replaceChildren(
    ...traits.map((id) => row(`${TRAITS[id].name}:`, `${TRAITS[id].about}${isPure(animal, id) ? '. Passes it on to all its young' : ''}`)),
    ...(inbreeding >= HEREDITY.inbred ? [row('Inbred:', 'weaker, because its parents were related')] : []),
    ...(looks ? [row(looks[0].toUpperCase() + looks.slice(1), 'for its kind')] : []),
  );
  $('traits').hidden = !$('traits').childElementCount;
}

function updateFishCard(fish) {
  showTraits(null);
  const species = FISH[fish.speciesId];
  $('animal-name').textContent = species.name;
  $('state').textContent = fish.alive ? (fish.state === 'flee' ? 'Swimming for its life' : STATES[fish.state]) : CAUSES[fish.cause];
  $('about').textContent = fish.alive ? `${fish.age < species.maturity ? 'Young, ' : ''}${inDays(fish.age)} old` : 'Sinking back into the water, where it feeds the weed.';
  $('animal-stats').hidden = !fish.alive;
  if (fish.alive) showStats(fish, ['health', 'hunger']);
}

// Where it lives, and with how many others.
function homeOf(world, animal) {
  const nest = nestOf(world, animal);
  if (!nest) return '';
  const name = NESTS[animal.speciesId].name.toLowerCase();
  if (!isBuilt(nest)) return `. Its ${name} is ${Math.round(nest.built * 100)}% built`;
  const others = world.organisms.filter((o) => o.alive && o.nest === nest.id).length - 1;
  return others ? `. Shares a ${name} with ${others} other${others === 1 ? '' : 's'}` : `. Lives alone in a ${name}`;
}

export function updateAnimalCard(animal, world) {
  if (animal.speciesId in FISH) return updateFishCard(animal);
  $('animal-name').textContent = SPECIES[animal.speciesId].name;
  $('state').textContent = !animal.alive ? CAUSES[animal.cause] : animal.state === 'flee' && world.fire ? 'Running for its life' : STATES[animal.state];
  const stage = !isAdult(animal) ? ', young' : oldness(animal) > 0 ? ', old' : '';
  const generation = generationOf(animal);
  showTraits(animal.alive ? animal : null);
  const expecting = animal.alive && animal.pregnant ? ', expecting' : '';
  $('about').textContent = `${animal.sex === 'female' ? 'Female' : 'Male'}${stage}, ${inDays(animal.age)} old${expecting}${homeOf(world, animal)}${generation > 1 ? `. Generation ${generation}` : ''}`;
  $('animal-stats').hidden = !animal.alive;
  if (!animal.alive) {
    const left = Math.max(1, Math.round((animal.remains / bodyOf(animal)) * 100));
    $('about').textContent = `${animal.crows ? `${scavengersOf(world).name} are feeding on it` : 'Feeding the soil'}. ${left}% of the body is left.`;
    return undefined;
  }
  // Owls never need to drink.
  const drinks = SPECIES[animal.speciesId].thirstRate > 0;
  showStats(animal, ['health', 'energy', 'hunger', ...(drinks ? ['thirst'] : [])]);
  return undefined;
}
