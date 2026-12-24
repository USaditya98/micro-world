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
  flee: 'Running from a fox',
  hunt: 'Hunting',
  rest: 'Resting',
};
const CAUSES = {
  hunger: 'Died of hunger',
  thirst: 'Died of thirst',
  age: 'Died of old age',
  fox: 'Caught by a fox',
};

const inDays = (hours) => {
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
};

export function updateAnimalCard(animal) {
  $('details').hidden = !animal;
  $('animal-name').textContent = animal ? SPECIES[animal.speciesId].name : 'No animal selected';
  $('state').textContent = animal ? (animal.alive ? STATES[animal.state] : CAUSES[animal.cause]) : 'Click an animal to see how it is doing.';
  if (!animal) return;
  const stage = isAdult(animal) ? '' : ', young';
  const expecting = animal.alive && animal.pregnant ? ', expecting' : '';
  $('about').textContent = `${animal.sex === 'female' ? 'Female' : 'Male'}${stage}, ${inDays(animal.age)} old${expecting}`;
  for (const key of ['health', 'energy', 'hunger', 'thirst']) {
    const value = Math.round(animal[key]);
    $(key).setAttribute('aria-valuenow', value);
    $(key).firstElementChild.style.width = `${value}%`;
    $(`${key}-value`).textContent = value;
  }
}
