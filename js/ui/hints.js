import { mudOf } from '../simulation/ground.js';
import { isSnowing } from '../simulation/weather.js';
import { setIcon } from './icons.js';
import { isTouch, wording } from './touch.js';

// Short tips that come up one at a time, when they are of use. Each is shown once, and
// closing it, or doing what it says, puts it away for good.
const KEY = 'micro-world-hints';
// Seconds before the first tip, between tips, and that each one stays.
const FIRST = 6, PAUSE = 35, STAYS = 16;

// when: the moment for it. done: the player has found out already.
const HINTS = [
  { id: 'look', text: isTouch ? 'Drag to look around, and pinch to zoom in.' : 'Drag to look around, and scroll to zoom in.', when: () => true },
  { id: 'select', text: 'Click an animal to see how it is doing.', when: () => true, done: (s) => s.selected },
  { id: 'follow', text: 'Use the target button on the card to follow this animal with the camera.', when: (s) => s.selected && !s.following, done: (s) => s.following },
  { id: 'life', text: 'The feather on the card gives this animal a name. Its whole life is then written down for you.', when: ({ world, animal }) => animal && !world.story, done: ({ world }) => Boolean(world.story) },
  { id: 'fog', text: 'Fog gathers on clear, still nights and lifts as the morning warms.', when: ({ world }) => world.weather.fog > 0.4 && world.clock.hour >= 5 && world.clock.hour <= 9 },
  { id: 'slow', text: 'Pick 0.25× or 0.5× to watch a hunt or a storm in slow motion.', when: ({ world }) => world.speed >= 1 && world.organisms.some((o) => o.alive && o.state === 'hunt'), done: ({ world }) => world.speed < 1 },
  { id: 'ground', text: 'Click the ground, a tree or a lake to see its soil, health or water.', when: ({ world }) => world.clock.tick > 30, done: (s) => s.ground },
  { id: 'dashboard', text: isTouch ? 'Tap Eco-Health to see how the whole ecosystem is doing.' : 'Click Eco-Health, or press D, to see how the whole ecosystem is doing.', when: ({ world }) => world.clock.tick > 40, done: (s) => s.dashboard },
  { id: 'hungry', text: 'Many animals are hungry. Blueprint Mode shows where the grass is.', when: ({ world }) => { const alive = world.organisms.filter((o) => o.alive); return alive.length > 10 && alive.filter((o) => o.hunger > 75).length > alive.length * 0.25; } },
  { id: 'storm', text: 'Animals take shelter in a storm, and lightning can strike the tallest trees.', when: ({ world }) => world.weather.type === 'storm' },
  { id: 'flowers', text: 'Bees and butterflies help flowers spread and trees bear fruit. The Pollination map in Blueprint Mode shows where they are busy.', when: ({ world }) => world.clock.tick > 60 && world.clock.hour >= 9 && world.clock.hour <= 15 && (world.insects?.visits ?? []).some((v) => v > 0.5) },
  { id: 'fire', text: 'A wildfire is burning. Water and wet ground stop it, and the ash it leaves feeds new growth.', when: ({ world }) => Boolean(world.fire) },
  { id: 'trails', text: 'Animals have worn trails into the ground by walking the same way. Follow one on the walk to see where it leads.', when: ({ world }) => (world.trails?.worn.filter((v) => v >= 0.55).length ?? 0) > 12 },
  { id: 'mud', text: 'Rain is washing soil off bare slopes, and the water turns brown. Trees and grass hold the soil.', when: ({ world }) => mudOf(world) > 0.45 },
  { id: 'crows', text: 'Birds are circling over a dead animal. They clean it up before it rots away.', when: ({ world }) => world.organisms.some((o) => o.crows) },
  { id: 'genes', text: 'Young take after both parents. Click the paw, then a species, to see which traits are spreading.', when: ({ world }) => world.organisms.some((o) => o.alive && o.generation > 2) },
  { id: 'mother', text: 'Large mothers stand up to hunters that come near their young. Look for one charging.', when: ({ world }) => world.organisms.some((o) => o.alive && o.state === 'protect') },
  { id: 'snow', text: 'In the snow, animals leave tracks and drink where the ice is open.', when: ({ world }) => isSnowing(world.weather) && world.weather.snow > 0.2 },
  { id: 'drought', text: 'Grass far from water withers in a drought. Choose rain under Weather to bring it back.', when: ({ world }) => world.levels === null && world.weather.type === 'drought' },
  { id: 'counts', text: 'Click the paw in the top bar to see every species, then one of them for its graph.', when: ({ world }) => world.clock.day >= 3, done: (s) => s.population },
  { id: 'blueprint', text: isTouch ? 'Maps colours the land by grass, water, food and more.' : 'Click Maps, or press B, to colour the land by grass, water, food and more.', when: ({ world }) => world.clock.day >= 3, done: (s) => s.blueprint },
  { id: 'care', text: 'Spend Bio-Points on animals, trees and works with the tools on the left. Keep every animal within its healthy range to earn more each day.', when: ({ world }) => Boolean(world.levels?.care) && world.clock.tick > 8, done: ({ world }) => Object.keys(world.levels?.care?.done ?? {}).length > 0 },
  { id: 'god', text: 'The tools on the left let you add animals, plant trees, shape the land and choose the weather.', when: ({ world }) => world.clock.day >= 4 && world.levels === null, done: (s) => s.god },
  { id: 'walk', text: isTouch ? 'Tap Walk to stroll through the forest yourself.' : 'Click Walk, or press V, to walk through the forest yourself.', when: ({ world }) => world.clock.day >= 2 },
  { id: 'safari', text: isTouch ? 'Tap Safari to drive an open jeep through the forest.' : 'Click Safari, or press G, to drive an open jeep through the forest.', when: ({ world }) => world.clock.day >= 3 },
  { id: 'photo', text: isTouch ? 'Photo Mode clears the screen and saves a picture of your world.' : 'Press P to clear the screen and take a picture of your world.', when: ({ world }) => world.clock.day >= 3 },
  { id: 'save', text: 'Open the menu at the top right to keep a copy of your world that you can come back to.', when: ({ world }) => world.clock.day >= 5 },
  { id: 'soil', text: 'Droppings, leaves and bodies feed the soil, and mushrooms work fastest where it is warm and damp.', when: ({ world }) => world.clock.day >= 7 },
];

// In a village other things are on the screen.
const NOT_IN_VILLAGE = new Set(['dashboard', 'counts', 'god', 'care', 'drought', 'hungry', 'trails']);
const VILLAGE_HINTS = [
  { id: 'v-build', text: 'Open Village on the left, choose a building, then click a place on the land.', when: ({ world }) => world.clock.tick > 6, done: ({ world }) => world.village?.buildings.length > 3 },
  { id: 'v-turn', text: 'Press R to turn a building before you place it.', when: ({ world }) => !isTouch && world.village.buildings.length > 3 && world.clock.day < 6 },
  { id: 'v-look', text: 'Click a villager or a building to see how it is doing.', when: ({ world }) => world.clock.day >= 2 },
  { id: 'v-zone', text: 'Zoning tells woodcutters where to fell trees, and keeps other woods safe.', when: ({ world }) => world.village.buildings.some(({ kind, built }) => kind === 'lumber' && built >= 1) },
  { id: 'v-food', text: 'Gardens and fields rest in winter. Fill the store before it comes.', when: ({ world }) => world.clock.day >= 8 },
];
export function createHints({ root, state }) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* Shown again, at worst. */ }
  const seen = new Set(Array.isArray(saved.seen) ? saved.seen : []);
  let off = saved.off === true;
  let current = null, left = 0, wait = FIRST, last = 0;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ seen: [...seen], off })); } catch { /* Not essential. */ } };

  const text = document.createElement('p');
  text.setAttribute('role', 'status');
  const close = document.createElement('button');
  close.type = 'button';
  setIcon(close, 'close', 'Close this tip');
  root.append(text, close);
  root.hidden = true;

  function putAway() {
    if (!current) return;
    if (current.id) { seen.add(current.id); keep(); }
    current = null;
    root.hidden = true;
    wait = PAUSE;
  }
  close.addEventListener('click', putAway);

  // now is in milliseconds. busy: something else needs the space.
  function update(now, { running, busy }) {
    const passed = Math.min(0.5, (now - last) / 1000);
    last = now;
    if (off && !current) return;
    if (current) {
      root.hidden = busy;
      if (busy) return;
      left -= passed;
      if (left <= 0 || current.done?.(state())) putAway();
      return;
    }
    if (!running || busy) return;
    wait -= passed;
    if (wait > 0) return;
    // Looks again in a moment when nothing fits.
    wait = 1;
    const about = state();
    const { village } = about.world ?? {};
    for (const hint of village ? [...VILLAGE_HINTS, ...HINTS] : HINTS) {
      if (seen.has(hint.id) || (village && NOT_IN_VILLAGE.has(hint.id))) continue;
      if (hint.done?.(about)) { seen.add(hint.id); continue; }
      if (!hint.when(about)) continue;
      current = hint;
      left = STAYS;
      text.textContent = wording(hint.text);
      root.hidden = false;
      return;
    }
  }

  return {
    update,
    // Something that has to be said now, whether or not tips are on.
    say(words) {
      current = { id: null };
      left = STAYS;
      text.textContent = words;
      root.hidden = false;
    },
    get isOn() { return !off; },
    // Turning tips on again starts them from the beginning.
    toggle() {
      off = !off;
      if (!off) seen.clear();
      current = null;
      root.hidden = true;
      wait = FIRST;
      keep();
    },
  };
}
