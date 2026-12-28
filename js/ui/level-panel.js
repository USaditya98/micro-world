import { wording } from './touch.js';
import { EXPANSIONS, LEVELS } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { availableSpots, goalOf, goalTarget, habitatOf, isLastLevel, lastLevel } from '../simulation/levels.js';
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

function describe(goal) {
  if (goal.births) return `Have ${goal.count} ${goal.births === 'deer' ? 'fawns' : `baby ${plural(goal.births)}`} born.`;
  const kept = Object.entries(goal.keep);
  const what = kept.length === 1 ? `at least ${kept[0][1]} ${plural(kept[0][0])}` : listed(kept.map(([id]) => plural(id)));
  return `Keep ${what} alive for ${goal.days} ${goal.season ? `${goal.season} ` : ''}days.`;
}

function advice(world, goal) {
  const counts = countPopulation(world);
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

// The level button in the top bar, and the goal card it opens. Hidden in free play.
export function createLevelPanel({ button, panel, onGrow, onPoint }) {
  let isOpen = false;
  let shown = '';
  let offered = '';
  const label = el('span');
  const mini = el('i');
  button.append(label, el('span', { className: 'meter' }, mini));
  const title = el('h2');
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close goal');
  const goalText = el('p');
  const fill = el('i');
  const amount = el('p', { className: 'note' });
  const tip = el('p', { className: 'tip' });
  tip.setAttribute('role', 'status');
  const land = el('p', { className: 'land' });
  const ways = el('div', { className: 'ways' });
  panel.append(el('div', { className: 'heading' }, title, close), land, goalText, el('div', { className: 'meter' }, fill), amount, tip, ways);

  // The same choices as the glowing areas, with what lies there.
  function offer(world) {
    const spots = world.levels.owned ? [] : availableSpots(world);
    const key = `${world.seed}:${spots.map((spot) => spot.id).join()}:${world.levels.number}`;
    if (key === offered) return;
    offered = key;
    ways.hidden = !spots.length;
    ways.replaceChildren(...spots.map((spot) => {
      const way = el('button', { type: 'button', textContent: `${WAYS[spot.id]}: ${habitatOf(world, spot).toLowerCase()}` });
      for (const type of ['pointerenter', 'focus']) way.addEventListener(type, () => onPoint(spot.id));
      for (const type of ['pointerleave', 'blur']) way.addEventListener(type, () => onPoint(null));
      way.addEventListener('click', () => onGrow(spot.id));
      return way;
    }));
  }

  const setOpen = (on) => {
    isOpen = on;
    panel.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
  };
  button.addEventListener('click', () => setOpen(!isOpen));
  close.addEventListener('click', () => { setOpen(false); button.focus(); });

  return function update(world) {
    const { levels } = world;
    button.hidden = !levels;
    if (!levels) {
      shown = '';
      return setOpen(false);
    }
    // Opens by itself whenever there is something new to say.
    const stage = `${world.seed}:${levels.number}:${levels.ready}`;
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
    label.textContent = `Level ${levels.number}`;
    title.textContent = levels.ready ? (isLastLevel(world) ? 'All levels complete' : `Level ${levels.number} complete`) : `Level ${levels.number}`;
    goalText.textContent = describe(goal);
    mini.style.width = `${(levels.progress / target) * 100}%`;
    fill.style.width = mini.style.width;
    amount.textContent = goal.births ? `${levels.progress} of ${target} born` : `${Math.floor(levels.progress / 24)} of ${goal.days} days`;
    panel.classList.toggle('done', levels.ready);
    button.classList.toggle('done', levels.ready);
    let text = advice(world, goal);
    if (levels.ready) {
      text = next ? wording(`${size ? 'Click a glowing area to add land there, or choose below.' : 'Click a glowing square to add land there.'}${next.unlocks ? ` ${SPECIES[next.unlocks].plural} will move in.` : ''}`) : 'Your forest is whole. Keep it going for as long as you like.';
    } else if (!text && next) text = next.unlocks ? `Next: more land and ${plural(next.unlocks)}.` : levels.number === lastLevel(world) - 1 ? 'Next: the last piece of land.' : 'Next: more land.';
    if (tip.textContent !== text) tip.textContent = text;
    return undefined;
  };
}
