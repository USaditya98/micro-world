import { BUILDINGS, GOODS, JOYS, JOY_NAMES, PAGES, VILLAGE_ZONES } from '../data/village.js';
import { yearDays } from '../simulation/calendar.js';
import { bedsFree, build, foodIn, givesOf, housedIn, isDone, isFull, isGrown, jobOf, priceOf, questsOf, setHands, slotsOf, stallsOpen, takeDown, trade, tradeLeft, workersOf } from '../simulation/village.js';
import { seasonOf } from '../simulation/weather.js';
import { fillBuildings } from '../rendering/village-pictures.js';
import { brushCells, createEditor } from '../world/editor.js';
import { buildingById, costOf, inWords, lacksFor, siteOf, whyNot } from '../world/site.js';
import { drawIcon, setIcon } from './icons.js';
import { drawMedal } from './toast.js';
import { isTouch, wording } from './touch.js';

// The screen of Village mode: the Village Builder and the other pages beside the rail, the bar with
// goods and people, the quest below, and the cards of buildings and villagers.
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const press = (text, onClick, props = {}) => { const node = el('button', { type: 'button', textContent: text, ...props }); node.addEventListener('click', onClick); return node; };
const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const whole = (n) => Math.floor(n).toLocaleString('en');
const PLACED = Object.keys(BUILDINGS).filter((kind) => !BUILDINGS[kind].first);
const TAB_ICONS = { housing: 'home', food: 'wheat', industry: 'axe', public: 'people' };
const SIZES = [[1, 'Small'], [2, 'Medium'], [4, 'Large']];
const DOING = {
  idle: 'Has some free time', walk: 'On the way', carry: 'Carries goods home', unload: 'Puts goods into the store', eat: 'Eats', draw: 'Drinks fresh water', sleep: 'Sleeps', lie: 'Rests by the fire', build: 'Builds', chop: 'Fells a tree', plant: 'Plants a tree', mine: 'Breaks stone',
  creep: 'Creeps up on an animal', aim: 'Aims with the bow', fish: 'Fishes', hoe: 'Tends the plants', reap: 'Brings in the harvest', mill: 'Grinds wheat', tend: 'Looks after the sheep', sell: 'Sells at the stall', pray: 'Is in the church', talk: 'Talks to a neighbour', play: 'Plays',
};
const LEFT = { home: 'had no home', hunger: 'did not have enough to eat', sad: 'was not happy here' };

export function createVillageMode({ panel, card, quest, bar, label, chips, canvas, view, toast, onChange, onSave, onToggle, onSelect, onFollow }) {
  let world = null, editor = null, page = null, tab = 'housing', held = null, turn = 0, radius = 2, shown = null, refresh = () => {}, refreshCard = () => {}, last = null, asked = false;
  let pointer = null, painting = false, laid = null, problem = null, said = '';

  // ---- The bar at the top, and the quest below.
  const happy = el('strong'), people = el('strong'), goods = el('span', { className: 'v-goods' });
  chips.append(
    press('', () => open('villagers'), { className: 'panel chip', title: 'What makes your villagers happy' }), press('', () => open('villagers'), { className: 'panel chip', title: 'Villagers and their work' }), press('', () => open('resources'), { className: 'panel chip', title: 'Goods in the store' }),
  );
  chips.children[0].append(drawIcon('smile'), el('span', { textContent: 'Happiness:' }), happy);
  chips.children[1].append(drawIcon('people'), el('span', { textContent: 'Villagers:' }), people);
  chips.children[2].append(drawIcon('boxes'), goods);
  const questText = el('button', { type: 'button', title: 'All quests' });
  questText.addEventListener('click', () => open('goals'));
  quest.append(questText);

  function showBar() {
    const { village } = world, list = questsOf(world), now = list.find((one) => one.open), next = list[list.indexOf(now) + 1];
    write(happy, `${Math.round(village.happy)}%`);
    chips.children[0].dataset.state = village.happy < 40 ? 'low' : village.happy < 65 ? 'fair' : 'good';
    write(people, String(village.people.length));
    write(goods, `Wood: ${whole(village.goods.wood)} • Stone: ${whole(village.goods.stone)} • Food: ${whole(foodIn(village))} • Gold: ${whole(village.goods.gold)}`);
    const line = now ? `Quest: ${now.text} (${now.now}/${now.need})${next ? ` • Next: ${next.text}` : ''}` : 'Every quest is done. Your village thrives!';
    if (line === said) return;
    said = line;
    questText.replaceChildren(drawIcon('scroll'), ...(now ? [el('b', { textContent: `Quest: ${now.text}` }), el('span', { className: 'v-count', textContent: `(${now.now}/${now.need})` }), ...(next ? [el('span', { className: 'v-next', textContent: `• Next: ${next.text}` })] : [])] : [el('b', { textContent: line })]));
  }
  // What happened since the last look.
  function tellNews() {
    const { news } = world.village, from = news.indexOf(last), fresh = last ? news.slice(from + 1) : news;
    last = news.at(-1) ?? last;
    for (const one of fresh) {
      const told = {
        quest: () => ['scroll', 'Quest completed', `${one.text ?? 'Well done'}${one.gold ? `. You get ${one.gold} gold.` : ''}`, 'goals'],
        came: () => ['people', one.names?.length > 1 ? 'Newcomers' : 'A newcomer', `${(one.names ?? [one.name]).join(' and ')} joined your village.`, 'villagers'],
        left: () => ['people', `${one.name} moved away`, `They ${LEFT[one.why] ?? 'left'}.`, 'villagers'],
        born: () => ['heart', 'A child is born', `Welcome, ${one.name}!`, 'villagers'],
        built: () => ['home', `${BUILDINGS[one.kind]?.name ?? 'A building'} finished`, BUILDINGS[one.kind]?.about ?? '', 'village'],
      }[one.type]?.();
      if (told) toast().show({ kind: `village-${one.type}`, picture: drawMedal(told[0], one.type === 'left' ? 'bronze' : 'gold'), title: told[1], text: told[2], open: () => open(told[3]) });
    }
  }

  // ---- The pages beside the rail.
  const title = el('h2'), body = el('div', { className: 'v-body' }), close = press('', () => open(null));
  setIcon(close, 'close', 'Close');
  panel.append(el('div', { className: 'heading' }, title, close), body);
  const NAMES = { village: 'Village Builder', zoning: 'Zoning', resources: 'Resources', villagers: 'Villagers', goals: 'Quests' };

  const meter = (name) => {
    const fill = el('i'), value = el('span', { className: 'value' }), box = el('div', { className: 'meter' }, fill);
    box.setAttribute('role', 'meter');
    box.setAttribute('aria-label', name);
    return { nodes: [el('span', { textContent: name }), box, value], set(share, text = `${Math.round(share * 100)}`) { fill.style.width = `${Math.min(1, share) * 100}%`; box.setAttribute('aria-valuenow', Math.round(share * 100)); write(value, text); } };
  };
  // How many work somewhere, with a button on each side.
  function hands(b) {
    const count = el('span'), less = press('−', () => change(-1), { title: 'One worker less' }), more = press('+', () => change(1), { title: 'One worker more' });
    const change = (by) => { setHands(world, b.id, slotsOf(b) + by); changed(); };
    return { node: el('div', { className: 'v-hands' }, less, count, more), set() { write(count, `${workersOf(world.village, b).length}/${slotsOf(b)}`); less.disabled = slotsOf(b) === 0; more.disabled = slotsOf(b) >= BUILDINGS[b.kind].jobs; } };
  }

  const pages = {
    village() {
      const tabs = Object.entries(PAGES).map(([id, { name }]) => { const node = press('', () => { tab = id; draw(); }, { title: name }); node.append(drawIcon(TAB_ICONS[id]), el('small', { textContent: name })); node.setAttribute('aria-pressed', String(id === tab)); return node; });
      const rows = PAGES[tab].list.map((kind) => {
        const art = el('span', { className: 'v-art' }), cost = el('small'), node = press('', () => (held?.kind === kind ? drop() : hold({ kind })), { className: 'v-row', title: BUILDINGS[kind].about });
        node.append(art, el('span', { className: 'v-words' }, el('b', { textContent: BUILDINGS[kind].name }), cost));
        return { kind, art, cost, node };
      });
      const about = el('p', { className: 'v-about' });
      body.replaceChildren(el('div', { className: 'v-tabs' }, ...tabs), el('h3', { textContent: PAGES[tab].title }), el('div', { className: 'v-rows' }, ...rows.map(({ node }) => node)), about);
      fillBuildings(rows.map(({ kind, art }) => [kind, art]), PLACED);
      return () => {
        for (const { kind, cost, node } of rows) {
          const lacks = lacksFor(world.village, kind);
          write(cost, inWords(costOf(kind)).replaceAll('·', '•'));
          node.classList.toggle('poor', lacks.length > 0);
          node.title = lacks.length ? `You need ${lacks.join(' and ')}.` : BUILDINGS[kind].about;
          node.setAttribute('aria-pressed', String(held?.kind === kind));
        }
        const words = held?.kind ? BUILDINGS[held.kind].about + (lacksFor(world.village, held.kind).length ? ` You need ${lacksFor(world.village, held.kind).join(' and ')}.` : '') : 'Choose a building, then a place on the land.';
        write(about, words);
      };
    },
    zoning() {
      const rows = [...Object.entries(VILLAGE_ZONES).map(([id, zone]) => [id, zone]), ['none', { name: 'Clear zone', colour: 'transparent', about: 'Takes a zone away again.' }]].map(([id, { name, colour, about }]) => {
        const dot = el('i', { className: 'v-dot' }), node = press('', () => (held?.zone === id ? drop() : hold({ zone: id })), { className: 'v-row v-zone' });
        dot.style.background = colour;
        node.append(dot, el('span', { className: 'v-words' }, el('b', { textContent: name }), el('small', { textContent: about })));
        return { id, node };
      });
      const sizes = SIZES.map(([size, name]) => { const node = press(name, () => { radius = size; refresh(); }); return { size, node }; });
      body.replaceChildren(el('div', { className: 'v-rows' }, ...rows.map(({ node }) => node)), el('h3', { textContent: 'Brush' }), el('div', { className: 'v-tabs' }, ...sizes.map(({ node }) => node)), el('p', { className: 'v-about', textContent: 'Choose a zone, then drag over the land.' }));
      return () => { for (const { id, node } of rows) node.setAttribute('aria-pressed', String(held?.zone === id)); for (const { size, node } of sizes) node.setAttribute('aria-pressed', String(size === radius)); };
    },
    resources() {
      const status = el('p', { className: 'v-about' }), lines = Object.entries(GOODS).map(([id, { name }]) => {
        const amount = el('strong'), change = el('small'), act = (much) => { problem = trade(world, id, much); changed(); if (problem) write(status, problem); };
        const sell = press('Sell 10', () => act(-10), { title: `${priceOf(id, false)} gold each` }), buy = press('Buy 10', () => act(10), { title: `${priceOf(id, true)} gold each` });
        return { id, amount, change, sell, buy, node: el('div', { className: 'v-good' }, el('span', { textContent: name }), el('span', { className: 'v-much' }, amount, change), sell, buy) };
      });
      const gold = el('strong');
      body.replaceChildren(el('p', { className: 'v-gold' }, drawIcon('coin'), 'Gold: ', gold), el('div', {}, ...lines.map(({ node }) => node)), status);
      return () => {
        const { village } = world, left = tradeLeft(village), open_ = stallsOpen(village).length > 0;
        write(gold, whole(village.goods.gold));
        for (const { id, amount, change, sell, buy } of lines) {
          const by = Math.round(village.today[id] ?? 0);
          write(amount, whole(village.goods[id]));
          write(change, by ? `${by > 0 ? '+' : '−'}${Math.abs(by)} today` : '');
          change.className = by < 0 ? 'less' : 'more';
          sell.disabled = !open_ || !left || village.goods[id] < 1;
          buy.disabled = !open_ || !left || village.goods.gold < priceOf(id, true);
        }
        write(status, !open_ ? 'A Market Stall with a trader lets you sell and buy goods.' : `The stalls can trade ${left} more goods today.`);
      };
    },
    villagers() {
      const facts = el('p', { className: 'v-about' }), joys = Object.keys(JOYS).map((id) => ({ id, ...meter(JOY_NAMES[id]) })), work = el('div'), list = el('div', { className: 'v-people' });
      body.replaceChildren(facts, el('h3', { textContent: 'What makes them happy' }), el('div', { className: 'stats' }, ...joys.flatMap(({ nodes }) => nodes)), el('h3', { textContent: 'Work' }), work, el('h3', { textContent: 'Everyone' }), list);
      let places = '', names = '', rows = [];
      return () => {
        const { village } = world, grown = village.people.filter(isGrown), homeless = village.people.filter((one) => !one.home).length, free = grown.filter((one) => !one.job).length;
        write(facts, `${village.people.length} people, ${village.people.length - grown.length} of them children. ${homeless ? `${homeless} without a home. ` : bedsFree(village) ? `Room for ${bedsFree(village)} more. ` : 'Every home is full. '}${free} free to build and help.`);
        for (const { id, set } of joys) set(village.joys[id] ?? 0);
        const sites = village.buildings.filter((b) => BUILDINGS[b.kind].jobs && isDone(b)), key = sites.map(({ id }) => id).join();
        if (key !== places || !rows.length) {
          places = key;
          rows = sites.map((b) => { const count = hands(b), name = press(BUILDINGS[b.kind].name, () => showBuilding(b.id), { className: 'v-link' }); return { count, node: el('div', { className: 'v-work' }, name, count.node) }; });
          work.replaceChildren(...(rows.length ? rows.map(({ node }) => node) : [el('p', { className: 'v-about', textContent: 'Nobody has a trade yet. Build a Lumber Camp or a garden.' })]));
        }
        for (const { count } of rows) count.set();
        const who = village.people.map((one) => `${one.id}${jobOf(village, one)}`).join();
        if (who === names) return;
        names = who;
        list.replaceChildren(...village.people.map((one) => { const node = press('', () => { showPerson(one.id); onSelect(one.id); }, { className: 'v-link' }); node.append(one.name, el('small', { textContent: jobOf(village, one) })); return node; }));
      };
    },
    goals() {
      const list = el('ol', { className: 'v-quests' });
      body.replaceChildren(list);
      let was = '';
      return () => {
        const all = questsOf(world), key = all.map((one) => `${one.now}${one.open}`).join();
        if (key === was) return;
        was = key;
        list.replaceChildren(...all.map((one) => el('li', { className: one.done ? 'done' : one.open ? 'now' : '' }, el('span', { textContent: one.text }), el('small', { textContent: one.done ? 'Done' : one.open ? `${one.now}/${one.need} • ${one.gold} gold` : `${one.gold} gold` }))));
      };
    },
  };
  function draw() {
    panel.hidden = !page;
    if (!page) return;
    title.textContent = NAMES[page];
    refresh = pages[page]();
    refresh();
    panel.scrollTop = 0;
  }
  function open(next) {
    if (next === page) next = null;
    // A building in hand stays there when only the page is closed on small screens.
    if (next !== page) drop();
    page = next;
    draw();
    onToggle();
  }

  // ---- The tool in hand: a building to place, or a zone to paint.
  const words = el('p'), round = press('', () => { turn = (turn + 1) % 4; laid = null; hover(); }), here = press('Build here', () => confirm(), { className: 'primary' }), done = press('', () => drop());
  words.setAttribute('role', 'status');
  setIcon(round, 'rotate', 'Turn the building (R)');
  setIcon(done, 'close', 'Done (Esc)');
  bar.append(words, round, here, done);
  function hold(next) {
    held = next;
    problem = null;
    laid = null;
    showBuilding(null);
    onSelect(null);
    view.showSite(null);
    view.setEditing(Boolean(held.zone));
    view.showZones(Boolean(held.zone));
    say();
    if (isTouch && window.innerWidth < 700) { page = null; draw(); } else refresh();
    onToggle();
  }
  function drop() {
    if (!held) return;
    held = null;
    painting = false;
    laid = null;
    view.showSite(null);
    view.showBrush(null);
    view.setEditing(false);
    view.showZones(false);
    say();
    refresh();
    onToggle();
  }
  function say() {
    // With a mouse, the words are beside the pointer.
    bar.hidden = !held || (!isTouch && Boolean(held.kind));
    label.hidden = !held?.kind || isTouch || !laid;
    round.hidden = !held?.kind;
    here.hidden = !held?.kind || !laid || Boolean(problem);
    if (!held) return;
    if (held.zone) { write(words, problem ?? (held.zone === 'none' ? 'Drag over a zone to clear it.' : `Drag over the land: ${VILLAGE_ZONES[held.zone].name}.`)); return; }
    const { name } = BUILDINGS[held.kind];
    write(words, problem ?? (laid ? `Place ${name}` : wording(`Click the land to place ${name}.`)));
    label.classList.toggle('no', Boolean(problem));
    label.replaceChildren(drawIcon('hammer'), el('span', { textContent: problem ?? `Place ${name} • [L-Click] Confirm • [R] Turn` }));
  }
  function hover() {
    if (!held || !pointer) return;
    if (held.zone) return;
    const cell = view.pickCell(...pointer);
    if (!cell) { if (laid) { laid = null; view.showSite(null); say(); } return; }
    const site = siteOf(world, held.kind, cell.x, cell.y, turn), key = `${site.x},${site.y},${site.w},${site.d},${site.turn}`;
    label.style.transform = `translate(${Math.min(pointer[0] + 18, window.innerWidth - label.offsetWidth - 12)}px, ${Math.min(pointer[1] + 18, window.innerHeight - 60)}px)`;
    if (laid?.key === key && laid.tick === world.clock.tick) return;
    laid = { site, key, tick: world.clock.tick };
    const lacks = lacksFor(world.village, held.kind);
    problem = lacks.length ? `You need ${lacks.join(' and ')}.` : whyNot(world, site, true);
    view.showSite(site, !problem);
    say();
  }
  function confirm(more = false) {
    if (!laid) return;
    problem = build(world, laid.site);
    if (problem) { view.showSite(laid.site, false); say(); return; }
    laid = null;
    view.showSite(null);
    view.groundEdited();
    changed();
    // With Shift, another one of the same kind may follow, as long as there is enough for it.
    if (!more || lacksFor(world.village, held.kind).length) drop();
    else say();
  }
  function paint() {
    const cell = view.pickCell(...pointer);
    view.showBrush(cell, radius);
    if (!cell || !painting || (laid?.x === cell.x && laid?.y === cell.y)) return;
    laid = cell;
    problem = editor.zone(held.zone === 'none' ? null : held.zone, brushCells(world, cell.x, cell.y, radius));
    if (!problem) { view.showZones(true); onChange(); }
    say();
  }
  function endStroke() {
    if (!painting) return;
    painting = false;
    laid = null;
    if (editor.commit()) onSave();
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (!held?.zone || event.button !== 0 || !event.isPrimary) { if (held?.zone) endStroke(); return; }
    pointer = [event.clientX, event.clientY];
    editor.begin();
    painting = true;
    laid = null;
    paint();
  });
  canvas.addEventListener('pointermove', (event) => { if (!held) return; pointer = [event.clientX, event.clientY]; });
  canvas.addEventListener('pointerleave', () => { if (painting || !held) return; pointer = null; label.hidden = true; });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, endStroke);
  window.addEventListener('keydown', (event) => {
    if (!world?.village || document.body.classList.contains('menu') || document.querySelector('dialog[open]') || event.target.closest?.('input, select')) return;
    if (event.key === 'Escape') { if (held) drop(); else if (page) open(page); else if (shown) { showBuilding(null); onSelect(null); } }
    if (event.code === 'KeyR' && held?.kind && !event.ctrlKey && !event.metaKey) { turn = (turn + 1) % 4; laid = null; hover(); }
  });

  // ---- The card of a building or a villager.
  const name = el('h2'), follow = press('', () => { onFollow(); refreshCard(); }), shut = press('', () => { showBuilding(null); onSelect(null); }), inside = el('div');
  setIcon(shut, 'close', 'Close');
  setIcon(follow, 'follow', 'Follow this villager');
  card.append(el('div', { className: 'heading' }, name, follow, shut), inside);
  function showBuilding(id) {
    const b = id && buildingById(world.village, id);
    shown = b ? { b: id } : null;
    asked = false;
    card.hidden = !b;
    if (!b) return;
    const data = BUILDINGS[b.kind], state = el('p', { className: 'v-state' }), about = el('p', { className: 'v-about', textContent: data.about }), count = data.jobs ? hands(b) : null, bars = el('div', { className: 'stats' }), grown = meter(isDone(b) ? 'Crop' : 'Built');
    const down = press('Take down', () => {
      if (!asked) { asked = true; write(down, 'Take it down for good?'); return; }
      const no = takeDown(world, b.id);
      if (no) { write(state, no); return; }
      showBuilding(null);
      view.groundEdited();
      changed();
    }, { className: 'small' });
    name.textContent = data.name;
    follow.hidden = true;
    inside.replaceChildren(state, about, bars, ...(count ? [el('div', { className: 'v-work' }, el('span', { textContent: `${data.job}s` }), count.node)] : []), ...(data.first ? [] : [down]));
    refreshCard = () => {
      const now = buildingById(world.village, b.id);
      if (!now) { showBuilding(null); return; }
      const { village } = world, gives = givesOf(now.kind);
      follow.hidden = true;
      if (!isDone(now)) { if (!bars.firstChild) bars.append(...grown.nodes); grown.set(now.built, `${Math.round(now.built * 100)}`); write(state, 'Villagers are building it'); if (count) count.node.parentNode.hidden = true; return; }
      if (count) { count.node.parentNode.hidden = false; count.set(); }
      if (data.crop) { if (!bars.firstChild) bars.append(...grown.nodes); grown.set(Math.min(1, now.grown)); } else bars.replaceChildren();
      write(state, data.homes ? (housedIn(village, now).length ? `Home of ${housedIn(village, now).map((one) => one.name).join(', ')}` : 'Nobody lives here yet')
        : data.first ? `${village.people.filter((one) => !one.home).length} sleep by the fire`
          : count && !workersOf(village, now).length ? 'Nobody works here now'
            : gives && isFull(village, now) ? `The store is full of ${GOODS[gives].name.toLowerCase()}` : gives ? `${whole(village.goods[gives])} ${GOODS[gives].name.toLowerCase()} in store` : 'In use');
    };
    refreshCard();
  }
  function showPerson(id) {
    const find = () => world.village.people.find((one) => one.id === id), one = find();
    shown = one ? { person: id } : null;
    card.hidden = !one;
    if (!one) return;
    const state = el('p', { className: 'v-state' }), about = el('p', { className: 'v-about' }), food = meter('Food'), water = meter('Water'), joy = meter('Happiness');
    name.textContent = one.name;
    follow.hidden = false;
    inside.replaceChildren(state, about, el('div', { className: 'stats' }, ...[food, water, joy].flatMap(({ nodes }) => nodes)));
    refreshCard = () => {
      const now = find();
      if (!now) { showPerson(null); onSelect(null); return; }
      const { village } = world, years = Math.floor(now.age / yearDays(world.clock));
      write(state, DOING[now.state] ?? 'Busy');
      write(about, `${jobOf(village, now)}. ${isGrown(now) ? '' : `${years ? `${years} years` : `${Math.floor(now.age)} days`} old. `}${now.home ? 'Has a home in a cottage.' : 'Has no home yet.'}${now.load ? ` Carries ${GOODS[now.load.good].name.toLowerCase()}.` : ''}`);
      food.set(1 - now.hunger / 100); water.set(1 - now.thirst / 100); joy.set(now.happy / 100);
    };
    refreshCard();
  }

  function changed() { onChange(); onSave(); update(); }
  function update() {
    if (!world?.village) return;
    showBar();
    tellNews();
    if (page) refresh();
    if (shown) refreshCard();
  }

  return {
    get on() { return Boolean(world?.village); },
    get page() { return page; },
    get holding() { return Boolean(held); },
    get placing() { return Boolean(held?.kind); },
    open,
    drop,
    update,
    showBuilding,
    showPerson,
    // The clock of the village counts years.
    clock() {
      const { day, hour } = world.clock, year = Math.floor((day - 1) / yearDays(world.clock)) + 1;
      return `Year ${year}, ${seasonOf(day, world).name} • Day ${day} — ${String(hour % 12 || 12).padStart(2, '0')}:00 ${hour < 12 ? 'AM' : 'PM'}`;
    },
    // Once for every picture, so that a fast mouse makes no extra work.
    frame() { if (!held || !pointer) return; if (held.zone) paint(); else hover(); },
    // A click on the land, with a building in hand.
    place(event) {
      pointer = [event.clientX, event.clientY];
      if (event.pointerType === 'touch') { laid = null; hover(); return; }
      hover();
      if (problem) return;
      confirm(event.shiftKey);
    },
    setWorld(next) {
      if (held) drop();
      world = next;
      document.body.classList.toggle('village', Boolean(world?.village));
      for (const node of [quest, chips]) node.hidden = !world?.village;
      page = null;
      shown = null;
      said = '';
      panel.hidden = card.hidden = bar.hidden = label.hidden = true;
      if (!world?.village) return;
      editor = createEditor(world);
      last = world.village.news.at(-1) ?? null;
      showBar();
    },
  };
}
export const villageLine = ({ village, clock }) => `Village, day ${clock.day}, ${village.people.length} villagers`;
