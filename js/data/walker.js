// Someone walking through the forest. Distances are in squares, which are about four metres,
// and speeds in squares per second.
export const WALKER = {
  eyes: 1.25, walks: 1.9, runs: 4.2, creeps: 0.95,
  // How much lower the eyes are when crouching, and when sitting.
  crouches: 0.42, sits: 0.4, wades: 0.55, jump: 3.3, gravity: 9.5,
  // Whoever wades deeper than this swims, this fast, or in a hurry. sinks: how much lower the eyes are then.
  floats: 0.8, swims: 0.85, races: 1.45, sinks: 0.24, trudges: 0.26,
  // Ground no steeper than this can be climbed, and out of the water a little steeper.
  climbs: 1.5, scrambles: 2.6, body: 0.24,
  // Animals run from closer than this: from someone standing still, walking,
  // running, crouching, and driving. Many animals mind a slow car less than a person on foot.
  scares: [1, 3, 6, 1, 2],
  carRoom: 2,
  // They look up from this much further off.
  watches: 3, watchesLow: 1,
  // Nobody minds a person further off than this. How each kind takes them is in tempers.js.
  minds: 12,
  // How far off an animal can be observed.
  observes: 22,
  // Through binoculars it is further. The width of their view, in degrees: usual, least, most.
  glasses: { observes: 60, view: 16, least: 7, most: 30 },
  // An hour lasts at least this many milliseconds on foot, or animals would dash past.
  hour: 5000,
  // Someone sitting down can let the hours pass, and slows them again for what they wait for.
  restHour: 800, watchHour: 3200, sitsWithin: 1.7,
  // How high the eyes of someone are above the water in a canoe, and how far away a sleeper sees their tent from.
  paddles: 0.82, tentFrom: 4.4,
};

// Calls heard from animals nearby: [start, length, from, to] in seconds and hertz.
const HOOT = [[0, 0.32, 390, 370], [0.55, 0.16, 385, 375], [0.78, 0.55, 395, 350]];
const SCREAM = [[0, 0.7, 2300, 1500], [0.8, 0.35, 2000, 1500]];
const QUACK = [[0, 0.11, 620, 420], [0.2, 0.11, 600, 410], [0.4, 0.13, 570, 380]];
const HONK = [[0, 0.16, 430, 520], [0.24, 0.24, 520, 400]];
const HOWL = [[0, 0.5, 300, 520], [0.5, 1.3, 520, 500], [1.8, 0.8, 500, 330]];
const YAP = [[0, 0.09, 720, 480], [0.18, 0.09, 740, 480], [0.38, 0.12, 760, 430]];
const BLEAT = [0, 1, 2, 3, 4].map((i) => [i * 0.09, 0.085, i % 2 ? 430 : 480, i % 2 ? 480 : 430]);
const ROAR = [[0, 0.5, 130, 105], [0.5, 1, 105, 70]];
const CHATTER = Array.from({ length: 7 }, (_, i) => [i * 0.075, 0.045, 2100 - i * 60, 1500]);
const TRUMPET = [[0, 0.3, 420, 720], [0.3, 0.7, 720, 560]];
export const CALLS = {
  owl: { notes: HOOT, night: true }, eagle: { notes: SCREAM }, duck: { notes: QUACK }, goose: { notes: HONK }, wolf: { notes: HOWL, night: true },
  fox: { notes: YAP }, goat: { notes: BLEAT }, cat: { notes: ROAR }, chatter: { notes: CHATTER }, elephant: { notes: TRUMPET },
};
export const VOICES = {
  owl: 'owl', himalayan_owl: 'owl', tawny_owl: 'owl', snowy_owl: 'owl', eagle_owl: 'owl',
  hawk_eagle: 'eagle', serpent_eagle: 'eagle', martial_eagle: 'eagle', harpy: 'eagle', wedge_tail: 'eagle',
  duck: 'duck', spotbill: 'duck', muscovy: 'duck', mallard: 'duck', wood_duck: 'duck', marbled_duck: 'duck',
  egyptian_goose: 'goose', bar_headed_goose: 'goose', snow_goose: 'goose',
  wolf: 'wolf', dhole: 'fox', jackal: 'wolf', grey_wolf: 'wolf', arctic_wolf: 'wolf', arabian_wolf: 'wolf', dingo: 'wolf',
  fox: 'fox', hill_fox: 'fox', red_fox: 'fox', arctic_fox: 'fox', fennec: 'fox',
  goat: 'goat', nilgiri_tahr: 'goat', himalayan_tahr: 'goat', chamois: 'goat', dall_sheep: 'goat', ibex: 'goat',
  tiger: 'cat', lion: 'cat', jaguar: 'cat', squirrel: 'chatter', giant_squirrel: 'chatter', red_squirrel: 'chatter', vervet: 'chatter', macaque: 'chatter', squirrel_monkey: 'chatter',
  asian_elephant: 'elephant', african_elephant: 'elephant',
};
