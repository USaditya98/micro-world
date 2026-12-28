import { wording } from './touch.js';
import { WORKS } from '../data/care.js';
import { canPay, nextLandCost } from '../simulation/care.js';
import { EXPANSIONS, FULL_SIZE, LEVELS } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { availableSpots, goalOf, goalTarget, habitatOf, holding, isLastLevel, lastLevel, worksLeft } from '../simulation/levels.js';
import { landSize } from '../world/grid.js';
import { countPopulation } from '../simulation/organism.js';
import { setIcon } from './icons.js';

const WAYS = { nw: 'North-west', ne: 'North-east', se: 'South-east', sw: 'South-west' };
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const plural = (id) => SPECIES[id].plural.toLowerCase();
const listed = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

// The works a goal asks for, ticked off as they are done.
function tasksOf(world, goal) {
  const left = new Map(worksLeft(world, goal));
  return world.levels.care ? Object.entries(goal.works ?? {}).map(([id, count]) => {
    const { verb, one, many } = WORKS[id], done = count - (left.get(id) ?? 0);
    return { text: `${verb} ${count} ${count === 1 ? one : many}: ${done} of ${count}`, met: done === count };
  }) : [];
}

function describe(goal) {
  if (goal.births) return `Have ${goal.count} ${goal.births === 'deer' ? 'fawns' : `baby ${plural(goal.births)}`} born.`;
  const kept = Object.entries(goal.keep);
  const what = kept.length === 1 ? `at least ${kept[0][1]} ${plural(kept[0][0])}` : listed(kept.map(([id]) => plural(id)));
  return `Keep ${what} alive for ${goal.days} ${goal.season ? `${goal.season} ` : ''}days.`;
}

function advice(world, goal) {
  const counts = countPopulation(world);
  const { care, number, ready } = world.levels;
  if (care) {
    const asked = goal.births ? [goal.births] : Object.keys(goal.keep);
    const missing = asked.filter((id) => !counts[id]);
    if (missing.length && !ready) return `${missing.length === 1 && LEVELS[number - 1].unlocks === missing[0] && !care.homes.includes(missing[0]) ? 'New: bring' : 'Bring'} in ${listed(missing.map(plural))} from the shop.`;
    const held = holding(world, goal);
    if (held.length && !ready) return `The goal is waiting: ${listed(held.map(plural))} must be back in the healthy range.`;
    const few = goal.births ? undefined : Object.entries(goal.keep).find(([id, least]) => counts[id] < least);
    return few ? `The count starts once you have ${few[1]} ${plural(few[0])}. You have ${counts[few[0]]}.` : '';
  }
  if (goal.births) {
    return counts[goal.births] ? '' : `There are no ${plural(goal.births)} left. One will wander in before long.`;
  }
  const short = Object.entries(goal.keep).filter(([id, least]) => counts[id] < least);
  if (!short.length) return '';
  const gone = short.filter(([id]) => !counts[id]).map(([id]) => plural(id));
  if (gone.length) return `There are no ${listed(gone)} left. Some will wander in before long.`;
  const [[id, least]] = short;
  return `The count starts once you have ${least} ${plural(id)}. You have ${counts[id]}.`;
}

// The goal card of a level, and in land the ways to grow. Hidden in worlds without levels.
export function createLevelPanel({ panel, land: ground, onGrow, onPoint, onToggle }) {
  let isOpen = false;
  let shown = '';
  let offered = '';
  let listedTasks = '';
  const title = el('h2');
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close goal');
  const goalText = el('p');
  const fill = el('i');
  const amount = el('span', { className: 'quest-count' });
  const tasks = el('ul', { className: 'tasks' });
  const tip = el('p', { className: 'tip' });
  tip.setAttribute('role', 'status');
  const land = el('p', { className: 'land' });
  const ways = el('div', { className: 'ways' });
  const price = el('p', { className: 'note' });
  panel.append(el('div', { className: 'heading' }, title, close), goalText, el('div', { className: 'quest-foot' }, el('div', { className: 'meter' }, fill), amount), tasks, tip);
  ground.append(land, price, ways);

  // The same choices as the glowing areas, with what lies there.
  function offer(world) {
    const spots = world.levels.owned ? [] : availableSpots(world);
    const key = `${world.seed}:${spots.map((spot) => spot.id).join()}:${world.levels.number}`;
    const poor = Boolean(world.levels.care) && !canPay(world, nextLandCost(world));
    for (const way of ways.children) way.disabled = poor;
    if (key === offered) return;
    offered = key;
    ways.hidden = !spots.length;
    ways.replaceChildren(...spots.map((spot) => {
      const way = el('button', { type: 'button', textContent: `${WAYS[spot.id]}: ${habitatOf(world, spot).toLowerCase()}` });
      for (const type of ['pointerenter', 'focus']) way.addEventListener(type, () => onPoint(spot.id));
      for (const type of ['pointerleave', 'blur']) way.addEventListener(type, () => onPoint(null));
      way.addEventListener('click', () => onGrow(spot.id));
      way.disabled = poor;
      return way;
    }));
  }

  const setOpen = (on) => {
    isOpen = on;
    panel.hidden = !on;
    onToggle();
  };
  close.addEventListener('click', () => setOpen(false));

  const update = (world) => {
    const { levels } = world;
    if (!levels) {
      shown = '';
      return isOpen ? setOpen(false) : undefined;
    }
    // Opens by itself whenever there is something new to say.
    const stage = `${world.seed}:${levels.number}:${levels.ready}:${levels.care?.trouble?.day ?? ''}:${levels.care?.news?.day ?? ''}`;
    if (stage !== shown) {
      shown = stage;
      setOpen(true);
    }
    const goal = goalOf(world);
    const target = goalTarget(goal);
    const next = isLastLevel(world) ? null : LEVELS[levels.number];
    const size = levels.owned ? null : landSize(levels);
    land.textContent = size ? `Land ${size} × ${size}, ${levels.grown.length} of ${EXPANSIONS} expansions` : '';
    land.hidden = !size;
    offer(world);
    title.textContent = levels.ready ? (isLastLevel(world) ? 'All levels complete' : `Level ${levels.number} complete`) : `Level ${levels.number}`;
    goalText.textContent = describe(goal);
    fill.style.width = `${(levels.progress / target) * 100}%`;
    const last = levels.care && !isLastLevel(world) && size !== FULL_SIZE;
    price.textContent = last ? `More land costs ${nextLandCost(world)} Bio-Points${levels.ready ? '. Choose where to grow:' : ', once the goal is reached.'}` : levels.ready ? '' : 'Land grows when the goal is reached.';
    amount.textContent = goal.births ? `${levels.progress} of ${target} born` : `${Math.floor(levels.progress / 24)} of ${goal.days} days`;
    panel.classList.toggle('done', levels.ready);
    const todo = tasksOf(world, goal);
    const key = todo.map(({ text }) => text).join();
    if (key !== listedTasks) {
      listedTasks = key;
      tasks.replaceChildren(...todo.map(({ text, met }) => el('li', { textContent: text, className: met ? 'met' : '' })));
    }
    tasks.hidden = !todo.length;
    let text = advice(world, goal);
    if (levels.ready && levels.care && next) {
      const cost = nextLandCost(world);
      text = canPay(world, cost) ? wording(`Click a glowing area to add land there, or open Terrain. It costs ${cost} Bio-Points.${next.unlocks ? ` You can then bring in ${plural(next.unlocks)}.` : ''}`) : `More land costs ${cost} Bio-Points. You have ${levels.care.points}.`;
    } else if (levels.ready) {
      text = next ? wording(`${size ? 'Click a glowing area to add land there, or open Terrain.' : 'Click a glowing square to add land there.'}${next.unlocks ? ` ${SPECIES[next.unlocks].plural} will move in.` : ''}`) : 'Your forest is whole. Keep it going for as long as you like.';
    } else if (!text && next) text = next.unlocks ? `Next: more land and ${plural(next.unlocks)}.` : levels.number === lastLevel(world) - 1 ? 'Next: the last piece of land.' : 'Next: more land.';
    if (tip.textContent !== text) tip.textContent = text;
    return undefined;
  };
  update.close = () => setOpen(false);
  update.toggle = () => setOpen(!isOpen);
  update.isOpen = () => isOpen;
  return update;
}
