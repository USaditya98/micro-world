import { SPECIES } from '../data/species.js';
import { isAdult } from '../simulation/organism.js';

const $ = (id) => document.getElementById(id);
const STATES = {
  idle: 'Looking around',
  wander: 'Exploring',
  search_food: 'Looking for grass',
  search_water: 'Heading to water',
  eat: 'Eating',
  drink: 'Drinking',
  seek_mate: 'Looking for a mate',
  flee: 'Running from a predator',
  hunt: 'Hunting',
  rest: 'Resting',
  roost: 'Flying to a tree to sleep',
};
const CAUSES = {
  hunger: 'Died of hunger',
  thirst: 'Died of thirst',
  age: 'Died of old age',
  fox: 'Caught by a fox',
  owl: 'Caught by an owl',
};

const inDays = (hours) => {
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
};

export function updateAnimalCard(animal) {
  $('animal-name').textContent = SPECIES[animal.speciesId].name;
  $('state').textContent = animal.alive ? STATES[animal.state] : CAUSES[animal.cause];
  const stage = isAdult(animal) ? '' : ', young';
  const expecting = animal.alive && animal.pregnant ? ', expecting' : '';
  $('about').textContent = `${animal.sex === 'female' ? 'Female' : 'Male'}${stage}, ${inDays(animal.age)} old${expecting}`;
  // Owls never need to drink.
  const drinks = SPECIES[animal.speciesId].thirstRate > 0;
  for (const node of [$('thirst-label'), $('thirst'), $('thirst-value')]) node.hidden = !drinks;
  for (const key of ['health', 'energy', 'hunger', 'thirst']) {
    const value = Math.round(animal[key]);
    $(key).setAttribute('aria-valuenow', value);
    $(key).firstElementChild.style.width = `${value}%`;
    $(`${key}-value`).textContent = value;
  }
}
