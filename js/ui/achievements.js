import { GROUPS, TIER_NAMES, TIERS } from '../data/achievements.js';
import { ALL } from '../core/achievements.js';
import { ageOf, companionOf, placeOfStory, wordsOf } from '../core/story.js';
import { lengthName } from '../core/field.js';
import { BIOMES, HOME } from '../data/biomes.js';
import { SPECIES } from '../data/species.js';
import { fillPictures } from '../rendering/tool-pictures.js';
import { drawIcon, setIcon } from './icons.js';
import { drawMedal } from './toast.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const TABS = [['goals', 'Goals', 'medal'], ['species', 'Species found', 'paw'], ['lives', 'Life stories', 'quill']];
const dateOf = (at) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The achievements: goals with medals, what was found in each land, and the lives of the
// animals that were followed. world() is the player's world, or null. canShow: whether it is on
// the screen, so that an animal in it can be shown.
export function createAchievementsBook({ dialog, achievements, journal, world, canShow, onJournal, onShow, onStop }) {
  let tab = 'goals', open = null, sure = null;
  const close = el('button', { type: 'button', className: 'map-close' });
  setIcon(close, 'close', 'Close');
  close.addEventListener('click', () => dialog.close());
  const total = el('span'), fill = el('i');
  const tabs = el('div', { className: 'journal-tabs' }), body = el('div', { className: 'deeds-body scroll' });
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Achievements');
  dialog.append(el('div', { className: 'journal-head' }, drawIcon('medal'), el('h2', { id: 'achievements-title', textContent: 'Achievements' }), el('div', { className: 'journal-whole' }, total, el('div', {}, fill)), close), tabs, body);

  const bar = (value, need) => { const line = el('i'); line.style.width = `${Math.min(1, value / need) * 100}%`; return el('div', { className: 'meter' }, line); };
  // The three medals of a goal, small, with those that are won in their colour.
  function pips(medals) {
    const row = el('span', { className: 'pips' }, ...TIERS.map((tier, i) => el('i', { className: medals[i] === null ? '' : tier, title: medals[i] === null ? `${TIER_NAMES[tier]}: not yet` : `${TIER_NAMES[tier]}, ${dateOf(medals[i])}` })));
    const won = TIERS.filter((_, i) => medals[i] !== null).map((tier) => TIER_NAMES[tier].toLowerCase());
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', won.length ? `Won: ${won.join(', ')}` : 'No medal yet');
    return row;
  }
  // The step that is next, or the last one when all are done.
  const stepOf = ({ medals }) => { const i = medals.indexOf(null); return i < 0 ? { i: TIERS.length - 1, done: true } : { i, done: false }; };
  const bestOf = ({ medals }) => TIERS.filter((_, i) => medals[i] !== null).at(-1);

  function goalCard(goal) {
    const { i, done } = stepOf(goal), need = goal.steps[i];
    const count = goal.counts ? goal.counts(Math.min(goal.value, need), need) : `${Math.min(goal.value, need)} / ${need}`;
    return el('li', { className: 'deed' }, drawMedal(goal.icon, bestOf(goal)), el('div', {},
      el('div', { className: 'deed-name' }, el('h4', { textContent: goal.name }), pips(goal.medals)),
      el('p', { textContent: goal.says(need) }),
      el('div', { className: 'deed-foot' }, bar(goal.value, need), el('span', { textContent: done ? 'Gold' : count }))));
  }
  function drawGoals({ goals }) {
    body.replaceChildren(...GROUPS.flatMap(([id, name]) => [el('h3', { textContent: name }), el('ul', { className: 'deeds' }, ...goals.filter((goal) => goal.group === id).map(goalCard))]));
  }

  function drawSpecies({ lands }) {
    const frames = [];
    body.replaceChildren(
      el('p', { className: 'deeds-note', textContent: 'Animals, insects, flowers and trees that you observe or photograph on a walk or safari are found. A third of a land earns bronze, two thirds silver, and all of it gold.' }),
      el('ul', { className: 'lands' }, ...lands.map((land) => {
        const { place, value, all } = land, known = place.animals.filter((kind) => journal.has({ type: 'animals', kind }));
        const faces = place.animals.map((kind) => {
          const found = known.includes(kind), frame = el('span', { className: found ? 'face' : 'face unknown', title: found ? SPECIES[kind].name : `${SPECIES[kind].name}: not found yet` });
          frames.push([kind, frame]);
          return frame;
        });
        const read = el('button', { type: 'button', className: 'small', textContent: 'Open in the journal' });
        read.setAttribute('aria-label', `Open ${place.name} in the field journal`);
        read.addEventListener('click', () => onJournal(place.id));
        const { i, done } = stepOf(land);
        return el('li', { className: place.animals.length > 20 ? 'land many' : 'land' }, el('div', { className: 'deed-name' }, drawMedal('globe', bestOf(land)), el('h4', { textContent: place.id ? place.name : 'Home forest' }), pips(land.medals)),
          el('div', { className: 'deed-foot' }, bar(value, all), el('span', { textContent: `${value} / ${all}` })),
          el('p', { textContent: done ? 'You have found everything that lives here.' : `${plural(known.length, 'animal')} of ${place.animals.length} found. ${plural(land.steps[i] - value, 'more find')} for ${TIER_NAMES[TIERS[i]].toLowerCase()}.` }),
          el('div', { className: 'faces' }, ...faces), read);
      })),
    );
    fillPictures(frames);
  }

  const lookOf = ({ speciesId }) => SPECIES[speciesId].name;
  const accentOf = ({ biome }) => (BIOMES[biome] ?? HOME).look.accent ?? '#6fbf6a';
  function drawLives() {
    const here = world(), now = here?.story ?? null, list = [...(now ? [now] : []), ...achievements.stories.filter((one) => !now || one.id !== now.id || one.seed !== now.seed)];
    if (!list.length) {
      body.replaceChildren(el('div', { className: 'empty' }, drawIcon('quill'), el('h3', { textContent: 'Follow one animal through its life' }),
        el('p', { textContent: 'Click an animal, then the feather on its card, and give it a name. Its first meal, its young, its narrow escapes and its last day are written down here.' })));
      return;
    }
    if (!list.includes(open)) open = list[0];
    const frames = [];
    const face = (story) => { const frame = el('span', { className: 'face' }); frame.style.borderColor = accentOf(story); frames.push([story.speciesId, frame]); return frame; };
    const cards = el('div', { className: 'lives scroll' }, ...list.map((story) => {
      const card = el('button', { type: 'button' }, face(story), el('span', {}, el('strong', { textContent: story.name }), el('small', { textContent: story === now ? `${lookOf(story)}, alive` : `${lookOf(story)}, ${plural(ageOf(story), 'day')} old` })));
      card.setAttribute('aria-pressed', String(story === open));
      card.addEventListener('click', () => { open = story; sure = null; draw(); });
      return card;
    }));
    const alive = open === now, one = alive ? companionOf(here) : null, hunter = SPECIES[open.speciesId].diet.prey.length > 0;
    const facts = [[alive ? 'Age' : 'Reached', plural(ageOf(open, one), 'day')], ['Young', open.had], ['Grandchildren', open.grand], hunter ? ['Catches', open.caught] : ['Escapes', open.escapes], ['Travelled', lengthName(open.walked)], ['Generation', open.generation]];
    const page = el('article', { className: 'journal-page scroll' },
      el('div', { className: 'life-head' }, face(open), el('div', {}, el('h3', { textContent: open.name }), el('p', { className: 'latin', textContent: `${lookOf(open)}, ${open.sex}. ${!open.biome || placeOfStory(open) === open.world ? open.world : `${open.world}, ${placeOfStory(open)}`}` }))),
      el('dl', { className: 'life-facts' }, ...facts.map(([name, value]) => el('div', {}, el('dd', { textContent: value }), el('dt', { textContent: name })))),
      el('ol', { className: 'life-line' }, ...open.events.map((event) => {
        const season = (BIOMES[open.biome] ?? HOME).seasons[event.season];
        return el('li', { className: `${season.id} ${event.type}` }, el('span', { textContent: `Day ${event.day}`, title: season.name }), el('p', { textContent: wordsOf(event, open) }));
      })),
      el('p', { className: 'first', textContent: alive ? 'The story goes on while the world runs.' : open.had ? `${open.left} of ${plural(open.had, 'young', 'young')} ${open.left === 1 ? 'was' : 'were'} alive on that day.` : '' }),
      actions(alive, one));
    page.scrollTop = 0;
    body.replaceChildren(el('div', { className: 'life-book' }, cards, page));
    fillPictures(frames);
  }
  function actions(alive, one) {
    const show = el('button', { type: 'button', className: 'small', textContent: `Show ${open.name}` }), stop = el('button', { type: 'button', className: 'small' });
    show.hidden = !one || !canShow();
    show.addEventListener('click', () => { dialog.close(); onShow(one); });
    const ask = alive ? 'Stop following' : 'Remove story';
    stop.textContent = sure === open ? `Press again to ${alive ? 'stop' : 'remove'}` : ask;
    // Pressed twice, as it cannot be taken back.
    stop.addEventListener('click', () => {
      if (sure !== open) { sure = open; stop.textContent = `Press again to ${alive ? 'stop' : 'remove'}`; return; }
      const gone = open;
      open = null;
      sure = null;
      if (alive) onStop(); else achievements.forget(gone);
      draw();
    });
    return el('div', { className: 'page-actions' }, show, stop);
  }

  function draw() {
    const list = achievements.list(journal, world()?.story), won = achievements.won;
    total.textContent = `${won} of ${ALL} medals`;
    fill.style.width = `${(won / ALL) * 100}%`;
    const counts = { goals: null, species: null, lives: achievements.stories.length + (world()?.story ? 1 : 0) || null };
    tabs.replaceChildren(...TABS.map(([id, name, icon]) => {
      const button = el('button', { type: 'button' }, drawIcon(icon), el('span', { textContent: name }), ...(counts[id] ? [el('small', { textContent: counts[id] })] : []));
      button.setAttribute('aria-pressed', String(id === tab));
      button.addEventListener('click', () => { tab = id; sure = null; draw(); });
      return button;
    }));
    body.dataset.tab = tab;
    body.scrollTop = 0;
    ({ goals: drawGoals, species: drawSpecies, lives: drawLives })[tab](list);
  }

  return {
    // Opens at a page, or where it was last.
    open(page = tab, story = null) {
      tab = page;
      open = story;
      sure = null;
      draw();
      if (!dialog.open) dialog.showModal();
    },
    // Something was added to a story. Whoever reads it sees that at once.
    refresh() {
      if (!dialog.open || tab !== 'lives' || sure) return;
      const read = body.querySelector('.journal-page')?.scrollTop ?? 0;
      draw();
      const page = body.querySelector('.journal-page');
      if (page) page.scrollTop = read;
    },
  };
}
