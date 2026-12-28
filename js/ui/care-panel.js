import { HEARTS, RANGES, RESEARCH, SPECIES_COST, STRAIN, TREE_COST, TREE_HINTS, TROUBLES, WORKS } from '../data/care.js';
import { PICTURES } from '../data/pictures.js';
import { SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { canPay, careFor, costOf, dailyPoints, groupSize, openLevel } from '../simulation/care.js';
import { goalOf, worksLeft } from '../simulation/levels.js';
import { moveAway, rangeOf, startResearch, stateOf } from '../simulation/management.js';
import { countPopulation } from '../simulation/organism.js';
import { setIcon } from './icons.js';
import { wording } from './touch.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const NEWS_DAYS = 3;
const pictureOf = (id) => WORKS[id]?.picture ?? (id in TREE_COST ? (id === 'pine' || id === 'larch' ? '🌲' : '🌳') : PICTURES[id]);
const nameOf = (id) => WORKS[id]?.name ?? TREES[id]?.name ?? SPECIES[id].plural;
const kin = (id) => SPECIES[id].plural.toLowerCase();
const days = (n) => (n === 1 ? '1 day' : `${n} days`);
const hintOf = (id) => WORKS[id]?.hint ?? (id in TREE_COST ? `Click soil to plant. ${TREE_HINTS[id]}` : `Click your land to bring in ${groupSize(id)} ${kin(id)}.`);
const byLevel = (ids) => ids.sort((a, b) => openLevel(a) - openLevel(b));
const TABS = {
  animals: ['Animals', byLevel(Object.keys(SPECIES_COST))],
  trees: ['Trees', byLevel(['tree', ...Object.keys(TREE_COST)])],
  land: ['Land', byLevel(Object.keys(WORKS).filter((id) => id !== 'tree'))],
};

// Who eats what, among the animals of the levels.
const FOODS = { grass: ['🌿', 'grass'], nuts: ['🌰', 'nuts'], weed: ['🌾', 'water weed'] };
function foodOf(id) {
  const { diet } = SPECIES[id];
  const prey = [...diet.prey, ...(diet.young ?? [])];
  const eats = [...Object.keys(FOODS).filter((food) => diet[food]).map((food) => FOODS[food]), ...prey.map((other) => [PICTURES[other], `${diet.young?.includes(other) ? 'young ' : ''}${kin(other)}`])];
  const hunters = TABS.animals[1].filter((other) => [...SPECIES[other].diet.prey, ...(SPECIES[other].diet.young ?? [])].includes(id)).map((other) => [PICTURES[other], kin(other)]);
  return { eats, hunters };
}
const inWords = (list) => list.map(([, word]) => word).join(', ');
const inPictures = (list) => list.map(([picture]) => picture).join('');

function newsText({ type, id }) {
  switch (type) {
    case 'passed': return `The land was ready for the ${TROUBLES[id].name.toLowerCase()}. You earned extra points.`;
    case 'hurt': return `The ${TROUBLES[id].name.toLowerCase()} found the land unprepared. Animals died.`;
    case 'sick': return `There were too many ${kin(id)}, and many died of sickness.`;
    case 'gone': return `The ${kin(id)} have died out. Research them to bring them back.`;
    case 'fire': return 'A wildfire has started. Water the flames to put them out.';
    case 'found': return `Research is done. You can bring ${kin(id)} back now.`;
    default: return 'You lost all your hearts. The goal starts again, and half your points are gone.';
  }
}

// The shop and the state of every kind, inside the goal card. One thing is taken up at a
// time, and a click on the land then spends the points.
// onChange(ground) runs after something was bought, and onPick when a choice is taken up.
export function createCarePanel({ panel, bar, view, onChange, onPick }) {
  let world = null, picked = null, note = '', tab = 'animals';
  const hearts = el('span', { className: 'hearts' });
  const news = el('p', { className: 'news' });
  news.setAttribute('role', 'status');
  const trouble = el('div', { className: 'trouble' });
  const troubleText = el('p');
  const troubleButton = el('button', { type: 'button' });
  trouble.append(troubleText, troubleButton);
  troubleButton.addEventListener('click', () => pick(TROUBLES[world.levels.care.trouble.type].work));
  const points = el('strong');
  const daily = el('small');
  const tabs = el('div', { className: 'care-tabs' });
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Shop');
  const root = el('section', { className: 'care' }, news, trouble, el('div', { className: 'care-head' }, el('span', { textContent: 'Shop' }), points, daily), tabs);
  root.setAttribute('aria-label', 'Shop');
  panel.append(root);
  panel.querySelector('h2').after(hearts);

  const tabButtons = new Map(), grids = new Map(), buttons = new Map(), rows = new Map();
  const wares = (id) => {
    const cost = el('b');
    const node = el('button', { type: 'button' }, el('span', { className: 'picture', textContent: pictureOf(id) }), el('span', { textContent: nameOf(id) }), cost);
    node.firstChild.setAttribute('aria-hidden', 'true');
    node.addEventListener('click', () => pick(picked === id ? null : id));
    buttons.set(id, { node, cost });
    return node;
  };
  // An animal also shows how many there are, and can be moved away or researched.
  const animal = (id) => {
    const count = el('small');
    const fill = el('i');
    const well = el('u');
    const meter = el('span', { className: 'range' }, well, fill);
    const side = el('button', { type: 'button', className: 'side' });
    side.addEventListener('click', () => {
      note = (world.levels.care.lost.includes(id) ? startResearch : moveAway)(world, id) ?? '';
      if (note) { side.title = note; update(world); }
      else onChange(false);
    });
    const row = el('div', { className: 'animal' }, wares(id), side, meter, count);
    rows.set(id, { row, count, fill, well, meter, side });
    return row;
  };
  for (const [key, [name, ids]] of Object.entries(TABS)) {
    const button = el('button', { type: 'button', textContent: name });
    button.addEventListener('click', () => { tab = key; update(world); });
    tabButtons.set(key, button);
    tabs.append(button);
    const grid = el('div', { className: key === 'animals' ? 'care-list' : 'care-grid' }, ...ids.map(key === 'animals' ? animal : wares));
    grids.set(key, grid);
    root.append(grid);
  }

  // The food chain: what each kind eats, and what hunts it.
  const chain = el('table', { className: 'chain' }, el('tr', {}, ...['', 'Eats', 'Hunted by'].map((textContent) => el('th', { textContent }))), ...TABS.animals[1].map((id) => {
    const { eats, hunters } = foodOf(id);
    const cell = (list) => {
      const node = el('td', { textContent: inPictures(list) || 'Nothing', title: inWords(list) });
      if (list.length) node.setAttribute('aria-label', inWords(list));
      return node;
    };
    return el('tr', {}, el('td', { textContent: `${PICTURES[id]} ${SPECIES[id].plural}` }), cell(eats), cell(hunters));
  }));
  const chainBox = el('div', { className: 'care-list' }, chain, el('p', { className: 'chain-note', textContent: 'Without hunters, plant eaters keep growing in number until they are crowded and fall ill.' }));
  const chainButton = el('button', { type: 'button', textContent: 'Food chain' });
  chainButton.addEventListener('click', () => { tab = 'chain'; update(world); });
  tabButtons.set('chain', chainButton);
  grids.set('chain', chainBox);
  tabs.append(chainButton);
  root.append(chainBox);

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

  function showAnimal(id, count) {
    const { care, number } = world.levels, row = rows.get(id);
    const [least, most] = rangeOf(world, id), state = stateOf(world, id, count);
    const locked = openLevel(id) > number, home = care.homes.includes(id), lost = care.lost.includes(id);
    const studied = care.research?.id === id;
    const span = Math.max(most * 1.4, count);
    row.meter.hidden = !home;
    row.count.hidden = locked || (!home && !lost);
    row.well.style.cssText = `left:${(least / span) * 100}%;width:${((most - least) / span) * 100}%`;
    row.fill.style.left = `${(count / span) * 100}%`;
    row.count.className = home ? state : 'few';
    const strain = care.strain[id] ?? 0;
    row.count.textContent = lost ? (studied ? `Research: ${days(Math.max(1, care.research.day - world.clock.day))} left` : 'Died out')
      : state === 'well' ? `${count}, healthy ${least} to ${most}`
        : state === 'few' ? `${count}, too few: needs ${least}`
          : `${count}, too many: over ${most}. Sick in ${days(Math.max(1, STRAIN.SICK - strain))}`;
    row.side.hidden = !(lost && !studied) && !(home && state === 'many');
    // Kinds that live here take a whole line, and the rest share one.
    row.row.classList.toggle('wide', home || lost);
    row.row.classList.toggle('act', !row.side.hidden);
    row.side.textContent = lost ? `Research ${RESEARCH.COST}` : `Move ${RANGES[id].away} away ${STRAIN.MOVE_COST}`;
    row.side.disabled = !canPay(world, lost ? RESEARCH.COST : STRAIN.MOVE_COST) || (lost && care.research !== null);
    row.side.title = lost ? `Study ${kin(id)} for ${days(RESEARCH.DAYS)}, then you can bring them back: ${RESEARCH.COST} points` : `Send ${RANGES[id].away} ${kin(id)} to another forest: ${STRAIN.MOVE_COST} points`;
  }

  function update(next) {
    if (next !== world) { world = next; picked = null; }
    const care = world.levels?.care;
    root.hidden = !care;
    hearts.hidden = !care;
    if (!care) picked = null;
    bar.hidden = !picked;
    if (!care) return;
    const { number, ready } = world.levels;
    const counts = countPopulation(world), wanted = new Set(ready ? [] : worksLeft(world, goalOf(world)).map(([id]) => id));
    hearts.textContent = '❤️'.repeat(care.hearts) + '🤍'.repeat(HEARTS - care.hearts);
    hearts.title = `${care.hearts} of ${HEARTS} hearts left`;
    hearts.setAttribute('role', 'img');
    hearts.setAttribute('aria-label', hearts.title);
    const fresh = care.news && world.clock.day - care.news.day < NEWS_DAYS;
    news.hidden = !fresh;
    if (fresh) {
      const text = newsText(care.news);
      if (news.textContent !== text) news.textContent = text;
      news.classList.toggle('good', care.news.type === 'passed' || care.news.type === 'found');
    }
    trouble.hidden = !care.trouble;
    if (care.trouble) {
      const { type, day, done: did, need } = care.trouble, { name, picture, work } = TROUBLES[type];
      const met = did >= need;
      troubleText.textContent = `${picture} ${name} in ${days(Math.max(1, day - world.clock.day))}. ${met ? 'You are ready.' : `${WORKS[work].verb} ${need} ${WORKS[work].many}: ${did} of ${need}`}`;
      trouble.classList.toggle('met', met);
      troubleButton.hidden = met;
      troubleButton.textContent = `${WORKS[work].name} ${costOf(work)}`;
      if (!met) wanted.add(work);
    }
    points.textContent = `★ ${care.points}`;
    daily.textContent = `+${dailyPoints(world)} a day`;
    daily.title = 'One more each day for every kind of animal in its healthy range';
    const flagged = new Set();
    for (const [id, { node, cost }] of buttons) {
      const locked = openLevel(id) > number, animalId = id in SPECIES_COST, lost = care.lost.includes(id);
      const call = !locked && !lost && (wanted.has(id) || (animalId && !ready && !counts[id]));
      node.disabled = locked || lost;
      node.classList.toggle('locked', locked);
      node.classList.toggle('poor', !locked && !canPay(world, costOf(id)));
      node.classList.toggle('wanted', call);
      node.setAttribute('aria-pressed', String(id === picked));
      cost.textContent = locked ? `🔒 Lv ${openLevel(id)}` : costOf(id);
      node.title = locked ? `Opens at level ${openLevel(id)}` : animalId ? `Bring in ${groupSize(id)} ${kin(id)}: ${costOf(id)} points. Eats ${inWords(foodOf(id).eats)}. Hunted by ${inWords(foodOf(id).hunters) || 'nothing'}.` : `${TREE_HINTS[id] ?? WORKS[id].hint} ${costOf(id)} points`;
      if (animalId) showAnimal(id, counts[id]);
      const strained = animalId && ((care.homes.includes(id) && stateOf(world, id, counts[id]) !== 'well') || (lost && !care.research));
      if (call || strained) flagged.add(Object.keys(TABS).find((key) => TABS[key][1].includes(id)));
    }
    for (const [key, button] of tabButtons) {
      button.setAttribute('aria-pressed', String(key === tab));
      button.classList.toggle('flag', flagged.has(key));
      grids.get(key).hidden = key !== tab;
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
    hover(cell) { if (picked) view.showBrush(cell, { water: 4, hay: 6, pond: 2, grass: 1 }[picked] ?? 0); },
    use(cell) {
      if (!cell) return undefined;
      note = careFor(world, picked, cell.x, cell.y) ?? '';
      if (note) return update(world);
      const id = picked;
      // Dear things are bought one at a time, so that a second click cannot waste points.
      if (!WORKS[id]?.again && !(id in TREE_COST)) pick(null);
      return onChange(!(id in SPECIES_COST));
    },
  };
}
