import { biomeOf, BIOMES, HOME } from '../data/biomes.js';
import { FACTS, STATUS } from '../data/facts.js';
import { FLOWERS_OF, INSECTS_OF, meadowOf } from '../data/meadow.js';
import { LIFE } from '../data/nests.js';
import { SPECIES } from '../data/species.js';
import { TREE_FACTS } from '../data/tree-facts.js';
import { TREES } from '../data/trees.js';
import { seasonAt } from '../simulation/calendar.js';

// The field journal of the forest walk. It belongs to the player, and not to one world: found
// keeps, for each kind, the place, day and weather of the first time, the seasons it was seen
// in, and the best photos, as { src, stars, marks, day, season, sky, where }.
export const KINDS = [['animals', 'Animals', 'paw'], ['insects', 'Insects', 'insect'], ['flowers', 'Wildflowers', 'flower'], ['trees', 'Trees', 'leaf']];
export const PLACES = [HOME, ...Object.values(BIOMES)];
export const placeKey = (place) => place.id ?? 'home';

// Everything that can be found in a place.
export function pagesOf(place) {
  const { flowers, insects } = meadowOf(place.id);
  return { animals: place.animals, insects: Object.keys(insects), flowers: Object.keys(flowers), trees: place.trees };
}
const entry = (type, kind) => ({ animals: SPECIES, insects: INSECTS_OF, flowers: FLOWERS_OF, trees: TREES }[type][kind]);
export const nameOf = ({ type, kind }) => entry(type, kind)?.name;
const keyOf = ({ type, kind }) => `${type}:${kind}`;

const hour = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const seasonsOf = (place, ids) => (ids.length === 4 ? 'All year' : place.seasons.filter(({ id }) => ids.includes(id)).map(({ name }) => name).join(', '));

// What a page says, from nature and not from the game.
export function pageOf({ type, kind }, place) {
  if (type === 'animals') {
    const { latin, size, weight, life, status, food, range, about } = FACTS[kind];
    return { latin, about, rows: [['Size', size], ['Weight', weight], ['Lives', life], ['Eats', food], ['Found in', range], ['Status', STATUS[status]]] };
  }
  if (type === 'trees') return { latin: TREE_FACTS[kind].latin, about: TREE_FACTS[kind].about, rows: [['Height', TREE_FACTS[kind].tall]] };
  const it = entry(type, kind);
  if (type === 'flowers') return { latin: it.latin, about: it.about, rows: [['Height', `About ${it.tall} cm`], ['Flowers in', seasonsOf(place, it.blooms)]] };
  return { latin: it.latin, about: it.about, rows: [it.bee ? ['Size', it.long] : ['Wingspan', `About ${it.wide} cm`], ['Look for it', 'On warm, dry days, near flowers']] };
}

// Where and when to look for something that is not found yet.
export function clueFor({ type, kind }, place) {
  if (type === 'trees') return 'Look at the trunks and crowns as you walk.';
  if (type === 'flowers') return `Look in the grass. In flower: ${seasonsOf(place, entry(type, kind).blooms).toLowerCase()}.`;
  if (type === 'insects') return 'Look near open flowers on a warm, dry day.';
  const sleeps = LIFE.sleeps[kind];
  return sleeps ? `Most active from ${hour(sleeps[1])} to ${hour(sleeps[0])}. Walk slowly.` : 'Awake by day. Walk slowly.';
}

export const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'];
const PHOTOS = 4;
const RARE = { storm: 'In a storm', hail: 'In the hail', snow: 'In the snow', blizzard: 'In a blizzard', fog: 'In the fog', heatwave: 'In a heatwave' };
const DOING = { drink: 'Drinking', eat: 'Feeding', forage: 'Feeding', hunt: 'Hunting', stalk: 'Hunting', warn: 'A warning', stare: 'Eye to eye', flee: 'On the run', play: 'At play', feed_young: 'Feeding its young', nurse: 'With its young', build: 'Building', sleep: 'Asleep' };
// One star for any photo, and more for what makes it special. sight: as view.ahead tells of it.
export function ratePhoto({ type, kind, id, off = 1, share = 0, clear = true }, { weather, clock, organisms }) {
  const marks = [];
  if (clear && off < 0.12) marks.push('Clear');
  if (type !== 'trees' && share > (type === 'animals' ? 0.3 : 0.16)) marks.push('Close-up');
  const rare = weather.rain > 0.15 && !RARE[weather.type] ? 'In the rain' : RARE[weather.type];
  if (rare) marks.push(rare);
  if ([5, 6, 17, 18].includes(clock.hour)) marks.push('Golden hour');
  if (type === 'animals' && ['VU', 'EN', 'CR'].includes(FACTS[kind]?.status)) marks.push('Rare species');
  const doing = type === 'animals' && DOING[organisms.find((o) => o.id === id)?.state];
  if (doing) marks.push(doing);
  return { stars: Math.min(3, 1 + marks.length), marks };
}

const isPhoto = (one) => typeof one?.src === 'string' && one.src.startsWith('data:image/jpeg;base64,') && [1, 2, 3].includes(one.stars) && Array.isArray(one.marks) && one.marks.every((mark) => typeof mark === 'string');
export const isJournal = (saved) => Boolean(saved?.found) && typeof saved.found === 'object' && Object.values(saved.found).every((one) => one && Number.isFinite(one.day) && typeof one.where === 'string' && (one.photos === undefined || (Array.isArray(one.photos) && one.photos.every(isPhoto))) && (one.seasons === undefined || (Array.isArray(one.seasons) && one.seasons.every((id) => SEASON_IDS.includes(id)))));

export function createJournal(saved, onChange = () => {}) {
  let found = isJournal(saved) ? { ...saved.found } : {};
  return {
    get found() { return found; },
    remove(sight, photo) {
      const page = found[keyOf(sight)];
      found[keyOf(sight)] = { ...page, photos: page.photos.filter((one) => one !== photo) };
      onChange({ found });
    },
    // Every photo of a place, the best ones first.
    photosOf: (place) => Object.entries(pagesOf(place)).flatMap(([type, kinds]) => kinds.flatMap((kind) => (found[keyOf({ type, kind })]?.photos ?? []).map((photo) => ({ sight: { type, kind }, photo })))).sort((a, b) => b.photo.stars - a.photo.stars || b.photo.day - a.photo.day),
    get: (sight) => found[keyOf(sight)],
    has: (sight) => keyOf(sight) in found,
    load(next) { if (isJournal(next)) found = { ...next.found, ...found }; },
    counts(place) {
      return Object.fromEntries(Object.entries(pagesOf(place)).map(([type, kinds]) => [type, { found: kinds.filter((kind) => keyOf({ type, kind }) in found).length, all: kinds.length }]));
    },
    // Returns what to tell the player.
    note(sight, world, sky, photo) {
      const key = keyOf(sight), before = found[key], name = nameOf(sight);
      if (!name) return null;
      const { day, hour: at } = world.clock, place = biomeOf(world), { index } = seasonAt(world.clock), season = place.seasons[index].name;
      const stamped = before?.seasons?.includes(SEASON_IDS[index]);
      if (before && !photo && stamped) return `${name}: ${pageOf(sight, place).about}`;
      const now = { day, season, sky, where: place.name };
      found[key] = { ...(before ?? { ...now, hour: at }), seasons: SEASON_IDS.filter((id, i) => i === index || before?.seasons?.includes(id)) };
      // The newest photo comes first, and the weakest old one makes way.
      if (photo) {
        const old = [...(before?.photos ?? [])];
        if (old.length >= PHOTOS) old.splice(old.reduce((worst, one, i) => (one.stars <= old[worst].stars ? i : worst), 0), 1);
        found[key].photos = [{ ...photo, ...now }, ...old];
      }
      onChange({ found });
      if (before) return photo ? `${'★'.repeat(photo.stars)}${'☆'.repeat(3 - photo.stars)} ${name}${photo.marks.length ? `: ${photo.marks.join(', ').toLowerCase()}` : ''}.` : `New season stamp: ${name} in ${season.toLowerCase()}.`;
      const { all, found: many } = this.counts(place)[sight.type] ?? {};
      return `New in your journal: ${name}. ${many} of ${all} ${KINDS.find(([id]) => id === sight.type)[1].toLowerCase()} found here.`;
    },
  };
}
