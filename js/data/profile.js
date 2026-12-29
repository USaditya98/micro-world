import { BIOMES, HOME } from './biomes.js';
import { FACTS } from './facts.js';
import { SPECIES } from './species.js';

export const PLACES = [HOME, ...Object.values(BIOMES)];
export const placeOf = (id) => PLACES.find(({ animals }) => animals.includes(id));
export const EXPLORED = PLACES.flatMap(({ animals }) => animals).filter((id, i, all) => all.indexOf(id) === i);

// A typical weight in kilograms, from the middle of the range in the facts.
export function weightOf(id) {
  const { weight } = FACTS[id];
  const unit = /tonnes/.test(weight) ? 1000 : /kg/.test(weight) ? 1 : 0.001;
  const range = weight.replaceAll(',', '').match(/[\d.]+/g).map(Number);
  return (range.reduce((sum, value) => sum + value, 0) / range.length) * unit;
}

const MEAT = /snake|spider|termite|\bants?\b|worm|egg|vole|rabbit|bird|insect|rodent|skunk|snail|deer|elk|moose|animal|pig|hare|squirrel|lizard|gaur|carrion|guineafowl|antelope|zebra|wildebeest|buffalo|fish|sloth|monkey|peccar|capybara|caiman|pika|mice|sheep|ibex|marmot|frog|beetle|boar|possum|wallab|kangaroo|lemming|egg|muskox|gazelle/i;
// How much of what an animal eats in nature is meat, by the kinds of food in its facts.
export function meatOf(id) {
  const foods = FACTS[id].food.split(/,| and /).filter((food) => food.trim());
  return foods.filter((food) => MEAT.test(food)).length / foods.length;
}

const topSpeed = ({ huntSpeed, fleeSpeed, speed }) => huntSpeed ?? fleeSpeed ?? speed;
const middle = ([low, high]) => (low + high) / 2;
const heavy = (kg) => (kg >= 1000 ? `${(kg / 1000).toFixed(1)} t` : kg >= 10 ? `${Math.round(kg)} kg` : kg >= 1 ? `${kg.toFixed(1)} kg` : `${Math.round(kg * 1000)} g`);

// The corners of the diagram. Size and diet come from nature, and the rest from the game.
const AXES = [
  { name: 'Diet', about: 'How much of its food is meat', value: meatOf, text: (v) => (v === 0 ? 'Plants' : v === 1 ? 'Meat' : v > 0.5 ? 'Mostly meat' : v < 0.5 ? 'Mostly plants' : 'Plants and meat'), full: true },
  { name: 'Size', about: 'Its typical weight in nature', value: weightOf, text: heavy, log: true },
  { name: 'Speed', about: 'Its top speed in the game, in squares an hour', value: (id) => topSpeed(SPECIES[id]), text: (v) => `${v} an hour` },
  { name: 'Lifespan', about: 'How long it lives in the game', value: (id) => SPECIES[id].lifespan / 24, text: (v) => `${Math.round(v)} days`, log: true },
  { name: 'Young', about: 'How many it has at a time in the game', value: (id) => middle(SPECIES[id].litter), text: (_, id) => `${[...new Set(SPECIES[id].litter)].join('–')} at a time` },
  { name: 'Numbers', about: 'How many can live in one world', value: (id) => SPECIES[id].maxPopulation, text: (v) => `Up to ${v}`, log: true },
];
const LIMITS = AXES.map(({ value, full, log }) => {
  if (full) return [0, 1];
  const all = EXPLORED.map(value).map((v) => (log ? Math.log(v) : v));
  return [Math.min(...all), Math.max(...all)];
});

// Each corner runs from 0, the least of all the animals, to 1, the most.
export const profileOf = (id) => AXES.map(({ name, about, value, text, log }, i) => {
  const own = value(id), [low, high] = LIMITS[i];
  return { name, about, text: text(own, id), share: ((log ? Math.log(own) : own) - low) / (high - low) };
});

// Animals of one place, or of all, whose name, scientific name or home holds every word.
export function findAnimals(words, place = null) {
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  return PLACES.filter((one) => !place || one === place).map((one) => ({
    place: one,
    animals: one.animals.filter((id) => {
      const text = `${SPECIES[id].name} ${SPECIES[id].plural} ${FACTS[id].latin} ${one.name}`.toLowerCase();
      return wanted.every((word) => text.includes(word));
    }),
  })).filter(({ animals }) => animals.length);
}
