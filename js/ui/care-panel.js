import { SPECIES_COST, WORKS } from '../data/care.js';
import { PICTURES } from '../data/pictures.js';
import { SPECIES } from '../data/species.js';
import { careFor, canPay, choices, costOf, dailyPoints, groupSize } from '../simulation/care.js';
import { goalOf, isHome, worksLeft } from '../simulation/levels.js';
import { countPopulation } from '../simulation/organism.js';
import { setIcon } from './icons.js';
import { wording } from './touch.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const nameOf = (id) => WORKS[id]?.name ?? SPECIES[id].plural;
const hintOf = (id) => WORKS[id]?.hint ?? `Click your land to bring in ${groupSize(id)} ${SPECIES[id].plural.toLowerCase()}.`;

// What care points can buy, inside the goal card. One choice is taken up at a time and
// stays until it is put away, and each click on the land then spends the points.
// onChange(ground) runs after something was bought, and onPick when a choice is taken up.
export function createCarePanel({ panel, bar, view, onChange, onPick }) {
  let world = null, picked = null, note = '';
  const points = el('strong');
  const daily = el('small');
  const grid = el('div', { className: 'care-grid' });
  const root = el('section', { className: 'care' }, el('div', { className: 'care-head' }, el('span', { textContent: '★ Care points' }), points, daily), grid);
  root.setAttribute('aria-label', 'Spend care points');
  panel.append(root);
  const buttons = new Map([...Object.keys(WORKS), ...Object.keys(SPECIES_COST)].map((id) => {
    const node = el('button', { type: 'button' }, el('span', { className: 'picture', textContent: WORKS[id]?.picture ?? PICTURES[id] }), el('span', { textContent: nameOf(id) }), el('b', { textContent: costOf(id) }));
    node.firstChild.setAttribute('aria-hidden', 'true');
    node.addEventListener('click', () => pick(picked === id ? null : id));
    grid.append(node);
    return [id, node];
  }));

  // Says what a click does now, above the land.
  const message = el('p');
  message.setAttribute('role', 'status');
  const done = el('button', { type: 'button' });
  setIcon(done, 'close', 'Done (Esc)');
  done.addEventListener('click', () => pick(null));
  bar.append(message, done);

  function pick(id) {
    picked = id;
    note = '';
    if (!id) view.showBrush([]);
    onPick(id);
    update(world);
  }

  function update(next) {
    if (next !== world) { world = next; picked = null; }
    const care = world.levels?.care;
    root.hidden = !care;
    if (!care) picked = null;
    bar.hidden = !picked;
    if (!care) return;
    const open = choices(world), counts = countPopulation(world), wanted = worksLeft(world, goalOf(world)).map(([id]) => id);
    points.textContent = care.points;
    daily.textContent = `+${dailyPoints(world)} a day`;
    daily.title = 'More each day for every kind of animal that is doing well';
    for (const [id, node] of buttons) {
      node.hidden = !open.includes(id);
      if (node.hidden) continue;
      const missing = id in SPECIES_COST && !counts[id];
      node.classList.toggle('poor', !canPay(world, costOf(id)));
      node.classList.toggle('wanted', !world.levels.ready && (wanted.includes(id) || missing));
      node.setAttribute('aria-pressed', String(id === picked));
      node.title = `${id in WORKS ? `${WORKS[id].verb} a ${WORKS[id].one}` : `${isHome(world, id) ? 'Bring in' : 'Introduce'} ${groupSize(id)} ${nameOf(id).toLowerCase()}`}: ${costOf(id)} points`;
    }
    if (picked) {
      const cost = costOf(picked);
      message.textContent = note || (canPay(world, cost) ? wording(`${hintOf(picked)} It costs ${cost} of your ${care.points} points.`) : `This costs ${cost} points. You have ${care.points}, and earn ${dailyPoints(world)} a day.`);
    }
    bar.classList.toggle('problem', Boolean(note));
  }

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !picked || document.querySelector('dialog[open]')) return;
    event.stopImmediatePropagation();
    pick(null);
  });

  return {
    update,
    get picked() { return picked; },
    drop() { if (picked) pick(null); },
    hover(cell) { if (picked) view.showBrush(cell, picked === 'pond' ? 2 : picked === 'grass' ? 1 : 0); },
    use(cell) {
      if (!cell) return undefined;
      note = careFor(world, picked, cell.x, cell.y) ?? '';
      if (note) return update(world);
      const id = picked;
      // Dear things are bought one at a time, so that a second click cannot waste points.
      if (!WORKS[id]?.again) pick(null);
      return onChange(id in WORKS);
    },
  };
}
