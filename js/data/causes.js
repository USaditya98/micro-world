import { FISH } from './fish.js';
import { withArticle } from './natives.js';
import { SPECIES } from './species.js';

// How an animal or a fish died, in words.
export const CAUSES = {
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
  hunter: 'Shot by a hunter from the village',
  fisher: 'Caught by a fisher from the village',
};
for (const { id, name, diet } of Object.values(SPECIES)) if (diet.prey.length) CAUSES[id] ??= `Caught by ${withArticle(name)}`;
for (const { id, name, prey } of Object.values(FISH)) if (prey) CAUSES[id] ??= `Eaten by ${withArticle(name)}`;
