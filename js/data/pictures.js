// A small picture for each species in lists. Where no exact one exists, the closest relative.
const GROUPS = {
  '🐇': 'rabbit ghats_hare scrub_hare woolly_hare brown_hare arctic_hare desert_hare',
  '🦌': 'deer sambar klipspringer brocket musk_deer roe_deer caribou dorcas',
  '🐐': 'goat nilgiri_tahr himalayan_tahr chamois ibex',
  '🐑': 'dall_sheep',
  '🐿️': 'squirrel giant_squirrel red_squirrel',
  '🐹': 'agouti lemming',
  '🐭': 'bettong jerboa',
  '🐒': 'vervet squirrel_monkey',
  '🐨': 'koala',
  '🐾': 'red_panda quoll',
  '🐗': 'peccary tapir',
  '🦘': 'kangaroo rock_wallaby',
  '🦓': 'zebra',
  '🦒': 'giraffe',
  '🐘': 'asian_elephant african_elephant',
  '🦬': 'bison',
  '🐂': 'yak muskox',
  '🐪': 'camel',
  '🐦': 'emu',
  '🦆': 'duck spotbill egyptian_goose muscovy bar_headed_goose mallard wood_duck snow_goose marbled_duck',
  '🦅': 'hawk_eagle martial_eagle harpy wedge_tail',
  '🦉': 'owl himalayan_owl tawny_owl snowy_owl eagle_owl',
  '🦊': 'fox jackal hill_fox red_fox arctic_fox fennec',
  '🐺': 'wolf dhole grey_wolf arctic_wolf arabian_wolf',
  '🐕': 'dingo',
  '🐅': 'tiger',
  '🦁': 'lion',
  '🐆': 'ocelot jaguar snow_leopard',
  '🐟': 'fish',
};

export const PICTURES = Object.fromEntries(Object.entries(GROUPS).flatMap(([picture, ids]) => ids.split(' ').map((id) => [id, picture])));

// Beside the clock: the sun by day, and by night the moon in the same phase as in the sky.
const MOONS = ['🌕', '🌔', '🌓', '🌒', '🌑', '🌘', '🌗', '🌖'];
export const MOON_DAYS = 15; // From one full moon to the next: one season.
export function timePicture({ day, hour }) {
  if (hour === 5 || hour === 6) return '🌅';
  if (hour === 18 || hour === 19) return '🌇';
  if (hour > 6 && hour < 18) return '☀️';
  const turn = ((day + hour / 24) / MOON_DAYS) % 1;
  return MOONS[Math.round(turn * MOONS.length) % MOONS.length];
}

// Beside the weather: the weather itself, or in sunshine the season.
const SKIES = { Snow: '🌨️', Drizzle: '🌦️', cloudy: '☁️', rain: '🌧️', storm: '⛈️', drought: '🏜️' };
const SUNNY = {
  Spring: '🌷', Summer: '🌻', Autumn: '🍂', Winter: '❄️',
  'Hot season': '🌞', Monsoon: '🌿', 'Post-monsoon': '🌾', 'Dry winter': '🍂',
  'Long rains': '🌱', 'Green season': '🌿', 'Early dry season': '🌾', 'Late dry season': '🌾',
  'High water': '🌿', 'Falling water': '🌴', 'Low water': '🌴', 'Rising water': '🌿',
  Thaw: '🌱', 'Short summer': '🌼', 'First snow': '❄️', 'Polar winter': '❄️', 'Cool season': '🌵',
};
export const weatherPicture = (season, type, name) => SKIES[name] ?? SKIES[type] ?? SUNNY[season];
