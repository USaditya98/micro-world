import { wording } from './touch.js';
import { LEVELS } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { goalOf, goalTarget, isLastLevel } from '../simulation/levels.js';
import { countPopulation } from '../simulation/organism.js';
import { setIcon } from './icons.js';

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
    return counts[goal.births] ? '' : `There are no ${plural(goal.births)} left. Add a few with Edit world.`;
  }
  const short = Object.entries(goal.keep).filter(([id, least]) => counts[id] < least);
  if (!short.length) return '';
  const gone = short.filter(([id]) => !counts[id]).map(([id]) => plural(id));
  if (gone.length) return `There are no ${listed(gone)} left. Add a few with Edit world.`;
  const [[id, least]] = short;
  return `The count starts once you have ${least} ${plural(id)}. You have ${counts[id]}.`;
}

// The level button in the top bar, and the goal card it opens. Hidden in free play.
export function createLevelPanel({ button, panel }) {
  let isOpen = false;
  let shown = '';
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
  panel.append(el('div', { className: 'heading' }, title, close), goalText, el('div', { className: 'meter' }, fill), amount, tip);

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
    const next = LEVELS[levels.number];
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
      text = next ? wording(`Click a glowing square to add land there.${next.unlocks ? ` ${SPECIES[next.unlocks].plural} will move in.` : ''}`) : 'Your forest is whole. Keep it going for as long as you like.';
    } else if (!text && next) text = next.unlocks ? `Next: more land and ${plural(next.unlocks)}.` : 'Next: the last piece of land.';
    if (tip.textContent !== text) tip.textContent = text;
    return undefined;
  };
}
