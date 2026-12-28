import { CALLS, VOICES } from './walker.js';

// Calls that are only heard in Explore Animals: [start, length, from, to] in seconds and hertz.
const MORE = {
  thump: { name: 'Thumps the ground as an alarm', notes: [[0, 0.09, 120, 55], [0.34, 0.09, 115, 55], [0.62, 0.1, 110, 50]] },
  grunt: { name: 'A low grunt', notes: [[0, 0.16, 150, 105], [0.32, 0.2, 145, 95], [0.7, 0.24, 140, 90]] },
  squeak: { name: 'A thin squeak', notes: [[0, 0.06, 3400, 3900], [0.14, 0.06, 3500, 3900], [0.3, 0.09, 3700, 3200]] },
  bellow: { name: 'A deep, rolling bellow', notes: [[0, 0.35, 150, 235], [0.35, 1.1, 235, 205], [1.45, 0.45, 205, 120], [2.1, 0.7, 200, 125]] },
  bark: { name: 'A short alarm bark', notes: [[0, 0.13, 420, 250], [0.55, 0.13, 430, 250], [1.2, 0.15, 410, 240]] },
  whistle: { name: 'A sharp whistle', notes: [[0, 0.3, 2500, 3100], [0.42, 0.34, 3000, 2300]] },
  yowl: { name: 'A drawn-out yowl', notes: [[0, 0.35, 380, 620], [0.35, 0.6, 620, 560], [0.95, 0.4, 560, 330]] },
  drum: { name: 'A deep drumming, made in the throat', notes: [0, 1, 2, 3, 4].map((i) => [i * 0.36, 0.2, 105, 92]) },
  hum: { name: 'A quiet hum, heard at night', notes: [[0, 1.5, 92, 98], [1.7, 1.3, 98, 88]] },
  bray: { name: 'A quick, barking call', notes: [0, 1, 2].flatMap((i) => [[i * 0.42, 0.14, 520, 760], [i * 0.42 + 0.17, 0.17, 420, 310]]) },
};
const NAMES = {
  owl: 'A soft hoot', eagle: 'A high scream', duck: 'A quack', goose: 'A honk', wolf: 'A long howl', fox: 'Quick yaps',
  goat: 'A bleat', cat: 'A roar', chatter: 'Fast chatter', elephant: 'A trumpet call',
};
const OWN = {
  rabbit: 'thump', ghats_hare: 'grunt', scrub_hare: 'grunt', woolly_hare: 'grunt', brown_hare: 'grunt', arctic_hare: 'grunt', desert_hare: 'grunt',
  agouti: 'bark', bettong: 'grunt', kangaroo: 'thump', rock_wallaby: 'thump', lemming: 'squeak', jerboa: 'squeak',
  deer: 'bellow', sambar: 'bark', roe_deer: 'bark', brocket: 'grunt', musk_deer: 'grunt', caribou: 'grunt', dorcas: 'grunt', zebra: 'bray',
  klipspringer: 'whistle', peccary: 'grunt', nilgiri_tahr: 'whistle', himalayan_tahr: 'whistle', chamois: 'whistle', dhole: 'whistle',
  red_panda: 'chatter', koala: 'bellow', quoll: 'yowl', ocelot: 'yowl', snow_leopard: 'yowl', tapir: 'whistle',
  giraffe: 'hum', yak: 'grunt', bison: 'grunt', muskox: 'bellow', camel: 'bellow', emu: 'drum',
};

// What an animal sounds like, with a few words for it.
export function voiceOf(id) {
  const voice = OWN[id] ?? VOICES[id];
  return MORE[voice] ?? { name: NAMES[voice], notes: CALLS[voice].notes };
}
