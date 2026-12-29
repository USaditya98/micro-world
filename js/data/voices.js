import { temperOf } from './tempers.js';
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
  roar: { name: 'A loud roar, more like a beast than a bird', notes: [[0, 0.22, 260, 420], [0.3, 0.3, 430, 300], [0.8, 0.22, 260, 430], [1.1, 0.34, 430, 290]] },
  cackle: { name: 'A laughing cackle that speeds up', notes: Array.from({ length: 9 }, (_, i) => [i * 0.15 - i * i * 0.004, 0.07, 900 + i * 18, 640]) },
  tune: { name: 'A person whistling an aimless tune', notes: [[0, 0.3, 1500, 1720], [0.36, 0.22, 1700, 1450], [0.7, 0.42, 1340, 1880], [1.25, 0.26, 1880, 1600], [1.6, 0.5, 1480, 1300], [2.25, 0.36, 1560, 2050]] },
  screech: { name: 'Harsh, fast screeches', notes: [0, 1, 2].map((i) => [i * 0.26, 0.15, 2900, 2200]) },
  ring: { name: 'A trill, then a ringing kot-roo, kot-roo', notes: [...Array.from({ length: 6 }, (_, i) => [i * 0.07, 0.04, 1150, 1000]), ...[0, 1, 2, 3].flatMap((i) => [[0.6 + i * 0.42, 0.1, 900, 960], [0.74 + i * 0.42, 0.17, 1060, 980]])] },
  coo: { name: 'A deep, soft coo', notes: [[0, 0.4, 290, 260], [0.6, 0.22, 300, 280], [0.95, 0.22, 300, 280], [1.3, 0.26, 295, 260]] },
  whoop: { name: 'Booming whoops at dawn', notes: [0, 1, 2, 3].map((i) => [i * 0.44, 0.26, 300 + i * 12, 470 + i * 20]) },
  cooing: { name: 'A soft coo that keeps the troop together', notes: [[0, 0.34, 520, 780], [0.5, 0.4, 560, 820]] },
  saw: { name: 'A rasp like someone sawing wood', notes: [0, 1, 2, 3].flatMap((i) => [[i * 0.55, 0.22, 140, 105], [i * 0.55 + 0.27, 0.18, 95, 120]]) },
  huff: { name: 'Huffs and noisy sucking', notes: [[0, 0.18, 210, 130], [0.28, 0.18, 200, 125], [0.62, 0.5, 150, 240], [1.3, 0.5, 150, 235]] },
  growl: { name: 'A deep hiss, almost a growl', notes: [[0, 1.3, 175, 150], [1.6, 1.1, 165, 140]] },
  hiss: { name: 'A long hiss', notes: Array.from({ length: 16 }, (_, i) => [i * 0.07, 0.065, 5200 + (i % 3) * 700, 5900 - (i % 4) * 500]) },
  croak: { name: 'Quick, wet clucks', notes: [0, 1, 2, 3, 4].map((i) => [i * 0.17, 0.05, 760, 520]) },
  cluck: { name: 'A harsh, hen-like cluck from under the ground', notes: [0, 1, 2, 3].map((i) => [i * 0.34, 0.12, 330, 250]) },
  chirp: { name: 'High chirps above the noise of the stream', notes: [0, 1, 2, 3].map((i) => [i * 0.2, 0.08, 2700, 3000]) },
  bray: { name: 'A quick, barking call', notes: [0, 1, 2].flatMap((i) => [[i * 0.42, 0.14, 520, 760], [i * 0.42 + 0.17, 0.17, 420, 310]]) },
};
// What is heard when an animal warns someone: see tempers.js.
const LOW_GROWL = [[0, 0.5, 96, 78], [0.45, 0.95, 88, 64], [1.4, 0.5, 74, 52]];
const SNORT = [[0, 0.12, 210, 110], [0.26, 0.2, 180, 92]];
const WARNED = { ears: CALLS.elephant.notes, horns: SNORT, growl: LOW_GROWL, huff: MORE.huff.notes, hood: MORE.growl.notes, hiss: MORE.hiss.notes };
export const warningOf = (id) => WARNED[temperOf(id).warns] ?? null;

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
  gaur: 'bellow', leopard: 'saw', sloth_bear: 'huff', barking_deer: 'bark', nilgiri_langur: 'whoop', macaque: 'cooing', flying_squirrel: 'yowl',
  great_hornbill: 'roar', pied_hornbill: 'cackle', grey_hornbill: 'cackle', whistling_thrush: 'tune', malabar_parakeet: 'screech', barbet: 'ring', wood_pigeon: 'coo',
  king_cobra: 'growl', rock_python: 'hiss', pit_viper: 'hiss', monitor: 'hiss', gliding_frog: 'croak', purple_frog: 'cluck', torrent_toad: 'chirp',
  giraffe: 'hum', yak: 'grunt', bison: 'grunt', muskox: 'bellow', camel: 'bellow', emu: 'drum',
};

// What an animal sounds like, with a few words for it.
export function voiceOf(id) {
  const voice = OWN[id] ?? VOICES[id];
  return MORE[voice] ?? { name: NAMES[voice], notes: CALLS[voice].notes };
}

// The calls that carry through a forest. Quiet kinds keep to themselves, and frogs call at night.
const SILENT = ['thump', 'grunt', 'hiss', 'growl', 'hum', 'squeak'], NIGHT = ['croak', 'cluck'];
export function heardFrom(id) {
  const voice = VOICES[id] ?? OWN[id];
  if (!voice || SILENT.includes(voice)) return null;
  return CALLS[voice] ?? { ...MORE[voice], night: NIGHT.includes(voice) };
}
