// A small picture for each species in lists. Where no exact one exists, the closest relative.
const GROUPS = {
  '🐇': 'rabbit ghats_hare scrub_hare woolly_hare brown_hare arctic_hare desert_hare',
  '🦌': 'deer sambar barking_deer klipspringer brocket musk_deer roe_deer caribou dorcas',
  '🐐': 'goat nilgiri_tahr himalayan_tahr chamois ibex',
  '🐑': 'dall_sheep',
  '🐿️': 'squirrel giant_squirrel flying_squirrel red_squirrel',
  '🐹': 'agouti lemming',
  '🐭': 'bettong jerboa',
  '🐒': 'vervet squirrel_monkey nilgiri_langur macaque',
  '🐨': 'koala',
  '🐾': 'red_panda quoll',
  '🐗': 'peccary tapir',
  '🦘': 'kangaroo rock_wallaby',
  '🦓': 'zebra',
  '🦒': 'giraffe',
  '🐘': 'asian_elephant african_elephant',
  '🦬': 'bison gaur',
  '🐻': 'sloth_bear',
  '🦜': 'malabar_parakeet great_hornbill pied_hornbill grey_hornbill barbet',
  '🕊️': 'wood_pigeon',
  '🐍': 'king_cobra pit_viper rock_python',
  '🦎': 'monitor',
  '🐸': 'gliding_frog purple_frog torrent_toad',
  '🐂': 'yak muskox',
  '🐪': 'camel',
  '🐦': 'emu whistling_thrush',
  '🦆': 'duck spotbill egyptian_goose muscovy bar_headed_goose mallard wood_duck snow_goose marbled_duck',
  '🦅': 'hawk_eagle serpent_eagle martial_eagle harpy wedge_tail',
  '🦉': 'owl himalayan_owl tawny_owl snowy_owl eagle_owl',
  '🦊': 'fox jackal hill_fox red_fox arctic_fox fennec',
  '🐺': 'wolf dhole grey_wolf arctic_wolf arabian_wolf',
  '🐕': 'dingo',
  '🐅': 'tiger',
  '🦁': 'lion',
  '🐆': 'ocelot jaguar snow_leopard leopard',
  '🐟': 'fish',
};

export const PICTURES = Object.fromEntries(Object.entries(GROUPS).flatMap(([picture, ids]) => ids.split(' ').map((id) => [id, picture])));

// Beside the clock: the sun by day, and by night a golden moon in the same phase as in the sky.
export const MOON_DAYS = 15; // From one full moon to the next: one season of the usual length.
export function timePicture({ day, hour }) {
  if (hour === 5 || hour === 6) return '🌅';
  if (hour === 18 || hour === 19) return '🌄';
  if (hour > 6 && hour < 18) return '☀️';
  return moonPicture(((day + hour / 24) / MOON_DAYS) % 1);
}

// turn: 0 is a full moon, 0.5 a new one. The light leaves from the left and returns from there.
export function moonPicture(turn) {
  const across = Math.cos(turn * Math.PI * 2);
  const shade = `M0 -10A10 10 0 0 0 0 10A${(Math.abs(across) * 10).toFixed(1)} 10 0 0 ${across > 0 ? 1 : 0} 0 -10z`;
  return `<svg viewBox="-11 -11 22 22"><defs><radialGradient id="moonlight" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#ffe3a1"/><stop offset="0.6" stop-color="#f3b95c"/><stop offset="1" stop-color="#cf8a3c"/></radialGradient></defs><circle r="10" fill="url(#moonlight)"/><g fill="#c98742" opacity="0.45"><circle cx="-3.5" cy="-3" r="2.3"/><circle cx="3" cy="2.5" r="2.8"/><circle cx="-3" cy="4.5" r="1.5"/><circle cx="4" cy="-4.5" r="1.3"/></g><path d="${shade}" fill="#40386a" opacity="0.9"${turn > 0.5 ? ' transform="scale(-1 1)"' : ''}/></svg>`;
}

// Beside the weather: the weather itself, or in sunshine the season.
const SKIES = { Snow: '🌨️', Drizzle: '🌦️', cloudy: '☁️', rain: '🌧️', storm: '⛈️', drought: '🏜️', hail: '🌨️', blizzard: '🌨️', fog: '🌁', windy: '🌬️', heatwave: '🌡️' };
const SUNNY = {
  Spring: '🌷', Summer: '🌻', Autumn: '🍂', Winter: '❄️',
  'Hot season': '🌞', Monsoon: '🌿', 'Post-monsoon': '🌾', 'Dry winter': '🍂',
  'Long rains': '🌱', 'Green season': '🌿', 'Early dry season': '🌾', 'Late dry season': '🌾',
  'High water': '🌿', 'Falling water': '🌴', 'Low water': '🌴', 'Rising water': '🌿',
  Thaw: '🌱', 'Short summer': '🌼', 'First snow': '❄️', 'Polar winter': '❄️', 'Cool season': '🌵',
};
export const weatherPicture = (season, type, name) => SKIES[name] ?? SKIES[type] ?? SUNNY[season];
