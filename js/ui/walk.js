import { calm } from '../core/calm.js';
import { CANOE, createPaddling, farFromCanoe, inCanoe, landingOf } from '../core/boat.js';
import { CAMP, doorOf, lieOf, logFor, siteFor, tentBlocks } from '../core/camp.js';
import { WALKER } from '../data/walker.js';
import { temperOf, WARNINGS } from '../data/tempers.js';
import { hasYoung, noticeWalker, setWalker } from '../simulation/walker.js';
import { distance, isIce, isRiver, isWalkable, isWet, nearestWalkable } from '../world/grid.js';
import { SPECIES } from '../data/species.js';
import { ratePhoto } from '../core/journal.js';
import { isSnowing, isWet as isRainy } from '../simulation/weather.js';
import { ambientAt, soundOfStep, elevationOf, footingOf, lengthName, METRES, paceName, placeName, soundOf, windAt } from '../core/field.js';
import { directionOf } from './compass.js';
import { setIcon } from './icons.js';
import { createRide } from './ride.js';
import { createTopoMap } from './topo-map.js';
import { createWalkHud } from './walk-hud.js';
import { isTouch } from './touch.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const TURN = 0.0023, SWIPE = 0.0055, TILT = 1.35;
// The camera behind the person: how far away it is, at least and at most, and how far it tilts up.
const BACK = { usual: 3.4, least: 1.8, most: 6.5, tilt: 0.55 };
const KEY = 'micro-world-walk-view', WALKED = 'micro-world-walked';
// How long a call is shown, and how long someone listens, in milliseconds.
const CALL = 7000, LISTENS = 9000;
// Length of the thumb's way on the joystick, in dots.
const STICK = 52;
// Width of an ordinary look, in degrees.
const EYES = 62;
const GEARS = { Digit1: 'pause', Digit2: 'slow', Digit3: 'cruise', Numpad1: 'pause', Numpad2: 'slow', Numpad3: 'cruise' };
const WAITS = { sunrise: { hour: 6, name: 'Watch the sunrise', done: 'The sun is up.' }, sunset: { hour: 18, name: 'Watch the sunset', done: 'The sun has set.' }, rain: { name: 'Wait out the rain', done: 'The rain has passed.' } };
// The same from inside a tent.
const SLEEPS = { sunrise: 'Sleep until sunrise', sunset: 'Rest until sunset', rain: 'Wait out the rain' };
// How long the view stays where someone in a canoe turned it, in milliseconds.
const HANDS_OFF = 2200;

// The Human Forest View: the same living world, seen by someone walking in it. Either from
// just behind them or through their own eyes.
// onObserve is told which animal was chosen, or null. onToggle is told when it begins and ends.
// journal: { nameOf, has, note, open } keeps what has been found. A sight is what view.ahead tells of.
export function createWalk({ root, canvas, view, journal, onObserve, onMoved, onToggle }) {
  const held = new Set();
  let world = null, on = false, running = false, last = 0, seen = null, observed = null, shot = null, told = 0;
  let stick = null, swipe = null, drag = null, locks = false, lockedAt = 0;
  const me = { x: 0, y: 0, h: 0, up: 0, yaw: 0, tilt: 0, grounded: true, step: 0, speed: 0, wet: false, facing: 0, far: 0 };
  // How far behind the camera should be, and is. 0 is through their own eyes.
  let third = true, back = BACK.usual, away = 0;
  // Crouching, looking through binoculars, and sitting on a log: { spot, until, near }.
  let low = false, glasses = false, lens = EYES, zoom = WALKER.glasses.view, rest = null, pinch = null, sunk = 0;
  // What the compass shows, and how things were an hour ago.
  let water = null, lookedAt = 0, calls = [], moods = new Map(), moodTick = -1, moodAt = 0, warnedAt = 0, warning = null, advised = null;
  // The road of a safari, how far it went, and when the curtain may open.
  let road = null, driven = 0, curtainAt = 0;
  const sightings = new Map(), path = [];
  // What the cards say, looked up a few times a second, and an animal in view that nobody points at.
  // Who drives, on a safari.
  let ride = null;
  // Swimming, sitting in a canoe with a paddle, and the camp: the fire and the tent that were put up.
  let swims = false, rows = null, ashore = null, strokes = 0, turnedAt = 0;
  let camp = { fire: null, tent: null };
  let readAt = 0, spotted = null, spottedAt = 0, trail = null, nearWater = 9, listening = 0, walked = 0;
  try { walked = Number(localStorage.getItem(WALKED)) || 0; } catch { /* Counted from here on, then. */ }
  try { third = localStorage.getItem(KEY) !== 'eyes'; } catch { /* From behind, then. */ }

  const press = (text, className, act) => {
    const button = el('button', { type: 'button', className, textContent: text });
    button.addEventListener('click', act);
    return button;
  };
  const leave = el('button', { type: 'button', className: 'walk-round walk-leave' });
  setIcon(leave, 'close', 'Return to the ecosystem view (Esc)');
  leave.addEventListener('click', () => stop());
  const swap = el('button', { type: 'button', className: 'walk-round walk-swap' });
  const showSwap = () => setIcon(swap, ride?.on ? 'eye' : third ? 'eye' : 'person', ride?.on ? 'Change the view (C)' : third ? 'See through their eyes (C)' : 'See them from behind (C)');
  function change(on) {
    third = on;
    root.classList.toggle('behind', third);
    if (third) me.tilt = Math.min(me.tilt, BACK.tilt);
    showSwap();
    try { localStorage.setItem(KEY, third ? 'behind' : 'eyes'); } catch { /* Lasts until the page closes. */ }
  }
  showSwap();
  root.classList.toggle('behind', third);
  swap.addEventListener('click', () => { turnView(); swap.blur(); });
  const turnView = () => { if (ride.on) { ride.change(me); root.classList.toggle('behind', ride.looks !== 'guest'); } else change(!third); };
  const pages = el('button', { type: 'button', className: 'walk-round' }), chart = el('button', { type: 'button', className: 'walk-round' }), listens = el('button', { type: 'button', className: 'walk-round' });
  setIcon(chart, 'layers', 'Map');
  setIcon(listens, 'ear', 'Listen');
  chart.addEventListener('click', () => openMap());
  listens.addEventListener('click', () => listen());
  setIcon(pages, 'book', isTouch ? 'Field journal' : 'Field journal (J)');
  pages.addEventListener('click', () => { pages.blur(); openJournal(); });
  const news = el('p', { className: 'walk-news', hidden: true });
  news.setAttribute('role', 'status');
  const flash = el('i', { className: 'flash' });
  const knob = el('i'), pad = el('div', { className: 'walk-stick' }, knob);
  pad.setAttribute('aria-hidden', 'true');
  const help = el('p', { className: 'walk-help' });
  const DRIVE_KEYS = '<kbd>W</kbd> gas <kbd>S</kbd> brake, back <kbd>A</kbd><kbd>D</kbd> steer <kbd>Space</kbd> hand brake <kbd>Q</kbd> horn <kbd>T</kbd> let the driver drive <kbd>C</kbd> change view <kbd>B</kbd> binoculars <kbd>E</kbd> observe <kbd>F</kbd> photograph <kbd>M</kbd> map <kbd>J</kbd> journal <kbd>Esc</kbd> leave';
  const RIDE_KEYS = '<kbd>T</kbd> drive yourself <kbd>1</kbd> pause <kbd>2</kbd> slow <kbd>3</kbd> cruise <kbd>R</kbd> stop for a photo <kbd>C</kbd> change view <kbd>B</kbd> binoculars <kbd>E</kbd> observe <kbd>F</kbd> photograph <kbd>L</kbd> listen <kbd>M</kbd> map <kbd>J</kbd> journal <kbd>Esc</kbd> leave';
  const ALL_KEYS = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk <kbd>Shift</kbd> run <kbd>X</kbd> or <kbd>Z</kbd> crouch <kbd>Space</kbd> jump <kbd>B</kbd> binoculars <kbd>E</kbd> observe <kbd>F</kbd> photograph <kbd>L</kbd> listen <kbd>T</kbd> lantern <kbd>K</kbd> camp <kbd>R</kbd> sit, canoe, tent <kbd>M</kbd> map <kbd>J</kbd> journal <kbd>C</kbd> camera <kbd>Esc</kbd> leave';
  const ROW_KEYS = '<kbd>W</kbd> paddle <kbd>S</kbd> back <kbd>A</kbd><kbd>D</kbd> turn <kbd>R</kbd> get out <kbd>B</kbd> binoculars <kbd>E</kbd> observe <kbd>F</kbd> photograph <kbd>L</kbd> listen <kbd>T</kbd> lantern <kbd>M</kbd> map <kbd>J</kbd> journal <kbd>C</kbd> camera <kbd>Esc</kbd> leave';
  // All keys at first, and a small reminder once they have been read.
  let helpUntil = 0;
  function showHelp(whole) {
    helpUntil = whole ? performance.now() + 14000 : 0;
    help.innerHTML = ride.own ? DRIVE_KEYS : ride.on ? RIDE_KEYS : rows ? ROW_KEYS : ALL_KEYS;
    help.hidden = !whole;
  }
  const crouchButton = press('Crouch', '', () => crouch()), glassesButton = press('Zoom', '', () => look());
  glassesButton.setAttribute('aria-label', 'Binoculars');
  const jumpButton = press('Jump', '', () => jump()), lampButton = press('Lantern', 'walk-lamp away', () => light());
  // With the other tools, out of the way of the thumbs.
  const campButton = el('button', { type: 'button', className: 'walk-round' });
  setIcon(campButton, 'tent', 'Camp: a fire or a tent');
  campButton.addEventListener('click', () => { campButton.blur(); openCamp(); });
  const wheelButton = press('Drive', '', () => swapWheel());
  wheelButton.hidden = true;
  const buttons = el('div', { className: 'walk-buttons' }, crouchButton, wheelButton, press('Observe', '', () => observe()), glassesButton, press('Photo', '', () => shoot()), lampButton, jumpButton);
  const map = createTopoMap({ height: view.surfaceHeight, lake: () => view.lakeLevel });
  const hud = createWalkHud({ touch: isTouch, acts: { crouch: () => crouch(), look: () => look(), shoot: () => shoot(), listen: () => listen(), map: () => openMap(), journal: () => openJournal(), leave: () => stop(), gear: (id) => ride.gear(id), halt: () => ride.stop(), wheel: () => swapWheel(), horn: () => ride.honk(), view: () => turnView(), camp: () => openCamp(), ashore: () => land() } });
  ride = createRide({ view, tell: (words) => tell(words), isKnown: (kind) => journal.has({ type: 'animals', kind }) });
  const curtain = el('div', { className: 'walk-curtain', hidden: true }, el('b'), el('span', { textContent: 'One moment…' }));
  const sit = press('', 'walk-sit', () => use());
  const waits = el('div', { className: 'walk-waits', hidden: true }), camps = el('div', { className: 'walk-waits walk-camps', hidden: true });
  sit.hidden = true;
  root.append(el('div', { className: 'walk-glasses' }), ...hud.parts, ...(isTouch ? [el('div', { className: 'walk-top' }, campButton, listens, chart, pages, swap, leave)] : []), el('i', { className: 'walk-aim' }), news, sit, waits, camps, map.root, flash, curtain, ...(isTouch ? [pad, buttons] : [help]));

  function jump() {
    if (ride.on) return ride.own ? ride.honk() : ride.stop();
    if (rest) return rise();
    if (swims || rows) return undefined;
    if (low) return crouch(false);
    if (me.grounded) { me.up = WALKER.jump; me.grounded = false; }
    return undefined;
  }
  function crouch(on = !low) {
    if (rest || ((ride.on || swims || rows) && on)) return;
    low = on;
    crouchButton.setAttribute('aria-pressed', String(low));
    if (!isTouch) hud.press({ crouch: low });
  }
  function look(on = !glasses) {
    if (on && (swims || rest?.tent)) return;
    glasses = on;
    if (on) zoom = WALKER.glasses.view;
    root.classList.toggle('glasses', on);
    glassesButton.setAttribute('aria-pressed', String(on));
    if (!isTouch) hud.press({ look: on });
  }
  // The lantern is lit from dusk to dawn, unless its owner thinks otherwise. That lasts until the light changes.
  let dark = false, chosen = null;
  const isLit = () => !ride.on && !swims && (chosen ?? dark);
  function light() {
    if (ride.on || swims) return;
    chosen = !isLit();
    tell(chosen ? 'Your lantern is lit.' : 'You put out your lantern.');
  }
  function seeDark(hour) {
    const now = hour >= 18.9 || hour < 5.4;
    if (now !== dark) {
      dark = now;
      if (chosen === dark) chosen = null;
      if (dark && !ride.on && chosen === null) tell(isTouch ? 'It gets dark. Your lantern is lit.' : 'It gets dark. Your lantern is lit. Press T to put it out.');
      if (!dark) chosen = null;
    }
    lampButton.classList.toggle('away', !dark && !chosen);
    lampButton.setAttribute('aria-pressed', String(isLit()));
  }
  // Who drives the jeep: the player or its driver.
  function swapWheel() {
    if (!ride.on) return;
    const jump = ride.swap(me);
    held.clear();
    letGo();
    showRide();
    if (jump) {
      curtain.querySelector('b').textContent = 'Back to the road';
      curtain.classList.remove('open');
      curtain.hidden = false;
      curtainAt = performance.now() + 500;
      away = 0;
    }
    tell(ride.own ? HOW : 'The driver takes over. Look around as you like.');
  }
  const HOW = isTouch ? 'You drive. The left thumb steers: up is gas, down is brake.' : 'You drive: W is gas, S is brake, A and D steer.';
  function showRide() {
    root.classList.toggle('driving', ride.own);
    root.classList.toggle('behind', ride.on ? ride.looks !== 'guest' : third);
    hud.ride(ride.on, ride.own);
    jumpButton.textContent = !ride.on ? 'Jump' : ride.own ? 'Horn' : 'Stop';
    wheelButton.hidden = !ride.on;
    wheelButton.textContent = ride.own ? 'Driver' : 'Drive';
    if (!help.hidden) showHelp(true);
  }

  // Logs to sit on: those that lie there anyway, and the one beside the fire.
  const seats = () => (camp.fire?.log ? [...view.rests, camp.fire.log] : view.rests);
  // Sitting down on the closest log, and getting up again.
  const restNear = () => !ride.on && !swims && !rows && seats().find((spot) => Math.hypot(spot.x - me.x, spot.y - me.y) < WALKER.sitsWithin);
  const canoeNear = () => !ride.on && !rows && view.canoes.find((boat) => farFromCanoe(boat, me) < CANOE.boards);
  const tentNear = () => {
    if (!camp.tent || ride.on || swims || rows) return false;
    const door = doorOf(camp.tent);
    return Math.hypot(door.x - me.x, door.y - me.y) < CAMP.door;
  };
  // What R does here: get up, get out, get in or sit down.
  function use() {
    if (rest) return rise();
    if (rows) return land();
    if (tentNear()) return enter();
    const boat = canoeNear();
    if (boat) return board(boat);
    return settle();
  }

  // In a canoe, and out of it again.
  function board(boat) {
    if (world.water?.frozen && isIce(world, Math.floor(inCanoe(boat, 1).x), Math.floor(inCanoe(boat, 1).y))) { tell('The canoe is frozen into the ice.'); return; }
    crouch(false);
    closeCamp();
    swims = false;
    rows = createPaddling(boat, { depth: view.depthOf, trunks: view.trunks });
    ashore = null;
    strokes = 0;
    turnedAt = 0;
    held.clear();
    const seat = inCanoe(boat, CANOE.seat);
    Object.assign(me, { x: seat.x, y: seat.y, h: view.lakeLevel, up: 0, grounded: true, speed: 0, far: 0, wet: false, yaw: boat.yaw, facing: boat.yaw, tilt: third ? -0.2 : -0.12 });
    showRow();
    tell(isTouch ? 'You sit in the canoe. The left thumb paddles: up is ahead, to the sides it turns.' : 'You sit in the canoe. W paddles ahead, S back, A and D turn. R gets out.');
  }
  const stands = (x, y) => { const place = footing(x, y); return !place || place.deep > WALKER.floats || blocked(x, y) ? null : place.deep; };
  function land() {
    const { boat } = rows.now, shore = landingOf(boat, stands);
    // Far from the shore there is only the water.
    const at = shore ?? [1, -1].map((side) => inCanoe(boat, CANOE.seat, side * 0.75)).find((side) => footing(side.x, side.y));
    if (!at) return;
    rows = null;
    Object.assign(me, { x: at.x, y: at.y, speed: 0, far: 0, up: 0, grounded: true });
    const place = view.footing(me.x, me.y);
    me.h = floorOf(place);
    if (shore) { me.yaw = Math.atan2(at.x - boat.x, boat.y - at.y); me.facing = me.yaw; } else tell('You slip into the water. The canoe waits for you here.');
    held.clear();
    showRow();
  }
  function showRow() {
    root.classList.toggle('rowing', Boolean(rows));
    crouchButton.hidden = campButton.hidden = jumpButton.hidden = Boolean(rows);
    if (!isTouch) hud.row(Boolean(rows));
    if (!help.hidden) showHelp(true);
  }

  // The tent, from inside. Whoever sleeps sees it from outside, until they wake.
  function enter() {
    const door = doorOf(camp.tent), { yaw } = camp.tent;
    crouch(false);
    look(false);
    closeCamp();
    camp.tent.shut = true;
    rest = { spot: { x: camp.tent.x, y: camp.tent.y, yaw }, door, until: null, near: false, tent: true };
    Object.assign(me, { x: camp.tent.x, y: camp.tent.y, h: camp.tent.h, up: 0, grounded: true, speed: 0, facing: yaw + Math.PI, tilt: -0.16 });
    held.clear();
    if (dark) wait('sunrise'); else showWaits();
  }

  // Putting up a fire or a tent, and taking them away again.
  function closeCamp() { camps.hidden = true; }
  const fireNear = () => camp.fire && Math.hypot(camp.fire.x - me.x, camp.fire.y - me.y) < CAMP.tends;
  const campHere = () => ({
    footing: view.footing, trunks: view.trunks(), rain: isSnowing(world.weather) ? 0 : world.weather.rain ?? 0,
    iced: (x, y) => isIce(world, Math.floor(x), Math.floor(y)),
    rings: view.rests.map(({ x, y, yaw }) => ({ x: x + Math.sin(yaw) * CAMP.seat, y: y - Math.cos(yaw) * CAMP.seat, yaw })),
    things: [...solids(), ...seats().map(({ x, y }) => ({ x, y, r: 0.45 }))],
  });
  function lightFire() {
    closeCamp();
    if (camp.fire?.lit && fireNear()) {
      camp.fire.lit = false;
      tell('You pour water over the embers. The fire is out.');
      return;
    }
    const here = campHere();
    if (camp.fire && fireNear()) {
      if (here.rain > CAMP.drowns) { tell(siteFor('fire', me, here).no); return; }
      camp.fire.lit = true;
      tell('The fire burns again.');
      return;
    }
    // A little to the right of whoever is seen from behind, or they would hide it.
    const site = siteFor('fire', third ? { x: me.x, y: me.y, yaw: me.yaw + 0.42 } : me, here);
    if (site.no) { tell(site.no); return; }
    const high = (at) => at && { ...at, h: view.footing(at.x, at.y)?.h ?? me.h };
    const lie = lieOf('fire', site, view.footing);
    camp.fire = { ...site, h: lie?.h ?? me.h, lie, lit: true, log: site.ring ? null : high(logFor(site, me, here)) };
    tell(camp.fire.ring || camp.fire.log ? `Your campfire burns. Sit down on the log ${isTouch ? 'beside it' : 'with R'} to watch it.` : 'Your campfire burns.');
  }
  function pitch() {
    closeCamp();
    if (camp.tent && Math.hypot(camp.tent.x - me.x, camp.tent.y - me.y) < 3.4) {
      camp.tent = null;
      tell('You pack up your tent.');
      return;
    }
    const here = campHere(), old = camp.tent;
    camp.tent = null;
    const site = siteFor('tent', me, { ...here, things: [...solids(), ...seats().map(({ x, y }) => ({ x, y, r: 0.45 }))] });
    if (site.no) { camp.tent = old; tell(site.no); return; }
    const lie = lieOf('tent', site, view.footing);
    camp.tent = { ...site, h: lie.h, lie, shut: false };
    tell(isTouch ? 'Your tent stands. Go to its door to sleep in it.' : 'Your tent stands. Press R at its door to sleep in it.');
  }
  function openCamp() {
    if (ride.on || rest) return;
    if (!camps.hidden) { closeCamp(); return; }
    if (swims || rows) { tell('Go ashore first to make a camp.'); return; }
    const near = fireNear(), tent = camp.tent && Math.hypot(camp.tent.x - me.x, camp.tent.y - me.y) < 3.4, key = (n) => (isTouch ? '' : ` (${n})`);
    camps.replaceChildren(
      press(`${near ? (camp.fire.lit ? 'Put out the fire' : 'Light the fire again') : 'Light a campfire'}${key(1)}`, '', () => lightFire()),
      press(`${tent ? 'Pack up the tent' : 'Pitch the tent'}${key(2)}`, '', () => pitch()),
    );
    camps.hidden = false;
    camps.from = { x: me.x, y: me.y };
  }
  // The rain, and whoever walks off while they choose.
  function tendCamp() {
    if (camp.fire?.lit && !isSnowing(world.weather) && world.weather.rain > CAMP.drowns) { camp.fire.lit = false; tell('The rain puts out your campfire.'); }
    if (!camps.hidden && (rest || swims || rows || Math.hypot(camps.from.x - me.x, camps.from.y - me.y) > 1.2)) closeCamp();
  }
  // Round things of the camp that nobody walks through: { x, y, r }.
  const solids = () => [...(camp.tent ? tentBlocks(camp.tent) : []), ...(camp.fire ? [{ x: camp.fire.x, y: camp.fire.y, r: camp.fire.lit ? 0.36 : 0.26 }] : [])];
  // E sits down where there is nothing else to look at.
  const canSit = () => !rest && !glasses && Boolean(restNear()) && !(seen && seen.type !== 'trees');
  function settle() {
    const spot = restNear();
    if (rest || !spot) return;
    crouch(false);
    rest = { spot, until: null, near: false };
    Object.assign(me, { x: spot.x, y: spot.y, h: view.footing(spot.x, spot.y)?.h ?? me.h, up: 0, grounded: true, speed: 0, yaw: spot.yaw, facing: spot.yaw, tilt: third ? -0.08 : 0.02 });
    held.clear();
    showWaits();
  }
  function rise() {
    if (!rest) return;
    const { x, y, yaw } = rest.spot, { door } = rest;
    rest = null;
    waits.hidden = true;
    if (door) {
      camp.tent.shut = false;
      Object.assign(me, { x: door.x, y: door.y, h: view.footing(door.x, door.y)?.h ?? me.h, yaw: yaw + Math.PI, facing: yaw + Math.PI, tilt: third ? -0.14 : -0.04 });
      return;
    }
    // Beside the ring of stones, not in it.
    const next = [0.75, -0.75].map((side) => ({ x: x + Math.cos(yaw) * side + Math.sin(yaw) * 0.5, y: y + Math.sin(yaw) * side - Math.cos(yaw) * 0.5 })).find((at) => footing(at.x, at.y));
    if (next) Object.assign(me, next);
  }
  function wait(until) { rest.until = until; rest.near = false; showWaits(); }
  function showWaits() {
    waits.hidden = false;
    const raining = isRainy(world.weather.type);
    const choices = rest.until ? [press(rest.tent && rest.until === 'sunrise' ? 'Wake up' : 'Stop waiting', '', () => wait(null))] : [...(rest.tent ? [world.clock.hour >= 6 && world.clock.hour < 16 ? 'sunset' : 'sunrise'] : ['sunrise', 'sunset']), ...(raining ? ['rain'] : [])].map((id) => press(rest.tent ? SLEEPS[id] : WAITS[id].name, '', () => wait(id)));
    waits.replaceChildren(...choices, press(`${rest.tent ? 'Leave the tent' : 'Stand up'}${isTouch ? '' : ' (R)'}`, '', () => rise()));
    // Buttons need the mouse back. The walk goes on.
    if (locks) { locks = false; document.exitPointerLock(); }
  }
  function waitOn() {
    if (!rest?.until) return;
    const { hour, done } = WAITS[rest.until], now = world.clock.hour;
    // A sleeper wakes when the hour has come, and does not watch it pass.
    if (rest.tent && hour !== undefined) {
      if (now !== hour) return;
      tell(rest.until === 'sunrise' ? 'Good morning. The sun is coming up.' : 'The sun is about to set.');
      wait(null);
      return;
    }
    if (hour === undefined ? isRainy(world.weather.type) : !rest.near || now === hour - 1 || now === hour) {
      if (hour !== undefined && (now === hour - 1 || now === hour)) rest.near = true;
      return;
    }
    tell(done);
    wait(null);
  }

  function observe() {
    if (rest?.tent) return;
    if (canSit()) { settle(); return; }
    if (!(seen && seen.type !== 'trees') && trail) { tell(readTracks(trail)); return; }
    if (seen?.type === 'animals') remember(seen);
    if (seen && seen.type !== 'animals') { tell(journal.note(seen)); return; }
    observed = seen && seen.id !== observed ? seen.id : null;
    if (observed) tell(journal.note(seen));
    onObserve(observed);
  }
  function tell(words) {
    if (!words) return;
    news.textContent = words;
    news.hidden = false;
    told = performance.now() + 5200;
  }
  function shoot() {
    if (seen) {
      if (seen.type === 'animals') remember(seen);
      shot = { ...seen, rated: ratePhoto(seen, world) };
    } else if (trail) tell('Follow the tracks to photograph the animal itself.');
    else tell('Point at an animal, an insect, a flower or a tree first.');
  }
  // A picture has to be taken right after it is drawn, before the browser clears it.
  function drawn() {
    if (!shot || !on) return;
    const sight = shot, wide = Math.min(canvas.width, canvas.height * 1.5), high = wide / 1.5;
    shot = null;
    const picture = Object.assign(document.createElement('canvas'), { width: 420, height: 280 });
    picture.getContext('2d').drawImage(canvas, (canvas.width - wide) / 2, (canvas.height - high) / 2, wide, high, 0, 0, 420, 280);
    tell(journal.note(sight, { src: picture.toDataURL('image/jpeg', 0.82), ...sight.rated }));
    flash.classList.remove('go');
    void flash.offsetWidth;
    flash.classList.add('go');
  }
  function readTracks({ speciesId, tick, heading }) {
    const old = world.clock.tick - tick;
    return `${SPECIES[speciesId].name} tracks, ${old < 1 ? 'less than an hour' : `about ${old} ${old === 1 ? 'hour' : 'hours'}`} old, heading ${directionOf(Math.PI - heading)}.`;
  }
  // The compass keeps the last few kinds that were seen up close, where they were.
  function remember({ kind, point }) {
    sightings.delete(kind);
    sightings.set(kind, { id: `seen-${kind}`, icon: 'paw', x: point.x + world.size / 2, y: point.z + world.size / 2, className: 'seen' });
    if (sightings.size > 4) sightings.delete(sightings.keys().next().value);
  }
  // Told who called, and from where. Kinds that were never found stay a riddle.
  function heard(animal) {
    if (!on || rest || calls.some(({ of }) => of === animal)) return;
    calls = [...calls.slice(-2), { id: `call-${animal.id}`, of: animal, icon: 'ear', x: animal.x + 0.5, y: animal.y + 0.5, className: 'call', until: performance.now() + (listening ? LISTENS : CALL) }];
  }
  // Standing still to listen: calls carry further, and come one after the other.
  function listen() {
    if (!on || rest) return;
    if (listening) { listening = 0; return; }
    listening = performance.now() + LISTENS;
    calls = [];
    if (ride.on && !ride.now.photo) ride.stop();
    tell(ride.on ? 'The driver turns the engine off, and you listen.' : 'You hold your breath and listen.');
  }
  function openMap() {
    map.toggle(world);
    if (map.on && locks) { locks = false; document.exitPointerLock(); }
  }
  // What an animal that wants to be left alone is doing, once for each time.
  function noticeWarning(o, now) {
    const { name } = SPECIES[o.speciesId], stares = o.state === 'stare';
    if (!stares) warning = { of: o };
    // Another kind may have its say sooner.
    if ((advised && now < advised.at + (advised.kind === o.speciesId ? 14000 : 4000)) || (stares && now < warnedAt)) return;
    advised = { kind: o.speciesId, at: now };
    warnedAt = Math.max(warnedAt, now + 8000);
    const back = ride.on ? 'Give it room.' : stares ? 'Do not run.' : 'Step back slowly.';
    tell(`The ${name} ${stares ? 'is staring at you' : `${WARNINGS[temperOf(o.speciesId).warns]}${hasYoung(world, o) ? ' to guard its young' : ''}`}. ${back}`);
  }
  // Whether someone close by has just run off, or warns them.
  function noticeStartled(now) {
    if (moodTick === world.clock.tick && now < moodAt) return;
    moodTick = world.clock.tick;
    moodAt = now + 180;
    if (view.settled) noticeWalker(world);
    const before = moods;
    moods = new Map();
    let upset = null;
    for (const o of world.organisms) {
      if (!o.alive) continue;
      const far = distance(o, world.walker);
      if (far > 12) continue;
      const bolts = ['flee', 'hide'].includes(o.state), was = before.get(o.id);
      moods.set(o.id, { bolts, far, state: o.state });
      // The nearest one, and warnings before stares.
      if (['warn', 'stare'].includes(o.state) && was?.state !== o.state && (!upset || (o.state === 'warn') - (upset.state === 'warn') || distance(upset, world.walker) - far) > 0) upset = o;
      if (bolts && was && !was.bolts && was.far <= WALKER.scares[world.walker.pace] + 1 && world.walker.pace && now > warnedAt) {
        warnedAt = now + 25000;
        tell(`You startled ${/^[aeiou]/i.test(SPECIES[o.speciesId].name) ? 'an' : 'a'} ${SPECIES[o.speciesId].name}. ${low ? 'Stand still for a while.' : ride.on ? 'Slow down to come closer.' : rows ? 'Let the canoe drift to come closer.' : swims ? 'Swim slowly to come closer.' : isTouch ? 'Crouch to come closer.' : 'Crouch with X to come closer.'}`);
      }
    }
    if (upset) noticeWarning(upset, now);
  }
  function nearestWater() {
    let best = null;
    for (let i = 0; i < world.cells.length; i++) {
      const cell = world.cells[i];
      if (cell.type !== 'water' || isRiver(cell) || !isWet(world, cell)) continue;
      const x = (i % world.size) + 0.5, y = Math.floor(i / world.size) + 0.5, far = Math.hypot(x - me.x, y - me.y);
      if (!(far >= best?.far)) best = { id: 'water', icon: 'drop', x, y, far, className: 'water' };
    }
    return best && best.far > 2 ? best : null;
  }

  // Letting go of the mouse would otherwise end the walk.
  function openJournal() {
    held.clear();
    locks = false;
    if (document.pointerLockElement) document.exitPointerLock();
    journal.open();
  }

  // Ground under a point, or null where nobody can stand.
  function footing(x, y) {
    const place = view.footing(x, y);
    return place ?? null;
  }
  // What carries someone at a place: the ground, or the water where it is deep.
  const floorOf = (place) => Math.max(place.h, place.h + place.deep - WALKER.floats);
  const blocked = (x, y) => [...view.trunks(), ...solids()].some((trunk) => {
    const near = trunk.r + WALKER.body, now = Math.hypot(trunk.x - x, trunk.y - y);
    // Whoever is inside one already may always step out.
    return now < near && now < Math.hypot(trunk.x - me.x, trunk.y - me.y);
  }) || view.canoes.some((boat) => { const now = farFromCanoe(boat, { x, y }); return now < WALKER.body * 0.7 && now < farFromCanoe(boat, me); }) || view.inTheWay(x, y, me) !== null;
  function step(dx, dy) {
    const far = Math.hypot(dx, dy);
    if (!far) return false;
    const next = footing(me.x + dx, me.y + dy);
    if (!next || blocked(me.x + dx, me.y + dy)) return false;
    // Judged a little ahead, so that small bumps do not stop anyone.
    const ahead = footing(me.x + (dx / far) * 0.3, me.y + (dy / far) * 0.3);
    const here = footing(me.x, me.y);
    if (here && floorOf(next) > me.h + 0.02 && (floorOf(ahead ?? next) - floorOf(here)) / 0.3 > (here.deep > 0.1 ? WALKER.scrambles : WALKER.climbs)) return false;
    me.x += dx;
    me.y += dy;
    return true;
  }

  const face = (way, much) => { me.facing += Math.atan2(Math.sin(way - me.facing), Math.cos(way - me.facing)) * (1 - Math.exp(-much)); };

  function move(dt) {
    if (ride.on) {
      let turn = 0, gas = 0;
      for (const code of held) if (KEYS[code]) { turn += KEYS[code][0]; gas += KEYS[code][1]; }
      // Pushed to the side, the thumb steers without giving gas.
      if (stick) { turn += stick.dx * 1.15; gas -= Math.abs(stick.dy) < 0.16 ? 0 : stick.dy * 1.15; }
      const one = (v) => Math.max(-1, Math.min(1, v));
      running = false;
      ride.move(dt, me, last, { turn: one(turn), gas: one(gas), brake: held.has('Space') });
      return;
    }
    if (rows) { paddle(dt); return; }
    if (rest) {
      if (stick || [...held].some((code) => KEYS[code])) rise();
      else { running = false; me.speed = me.far = 0; return; }
    }
    let side = 0, ahead = 0;
    for (const code of held) if (KEYS[code]) { side += KEYS[code][0]; ahead += KEYS[code][1]; }
    if (stick) { side += stick.dx; ahead -= stick.dy; }
    const push = Math.hypot(side, ahead);
    const strength = Math.min(1, push);
    // The far end of the joystick runs.
    running = strength > 0 && (held.has('ShiftLeft') || held.has('ShiftRight') || (stick && push > 0.95 && !low)) && !glasses;
    const deep = view.footing(me.x, me.y)?.deep ?? 0;
    if (running && low) crouch(false);
    // The deeper the water, the harder it is to walk through.
    const wades = me.wet ? WALKER.wades + (WALKER.trudges - WALKER.wades) * Math.min(1, deep / WALKER.floats) : 1;
    const goal = strength * (swims ? (running ? WALKER.races : WALKER.swims) : (running ? WALKER.runs : low || glasses ? WALKER.creeps : WALKER.walks) * wades);
    me.speed += (goal - me.speed) * (1 - Math.exp(-dt * (swims ? 2.5 : 10)));
    me.far = 0;
    if (push > 0.05) {
      const way = Math.atan2(side, ahead) + me.yaw, far = me.speed * dt;
      const dx = Math.sin(way) * far, dy = -Math.cos(way) * far;
      // Slides along whatever is in the way.
      if (step(dx, dy) || step(dx, 0) || step(0, dy)) { me.step += far; me.far = far; }
      else me.speed = 0;
      face(way, dt * (swims ? 4 : 9));
    } else if (away < 0.5 || observed) face(me.yaw, dt * 5);
    const place = footing(me.x, me.y) ?? view.footing(me.x, me.y);
    if (!place) return;
    me.wet = place.deep > 0.08;
    // Where nobody can stand they swim, and a little further in before they stand again.
    const afloat = place.deep > WALKER.floats - (swims ? 0.07 : 0);
    if (afloat !== swims) {
      swims = afloat;
      if (swims) { crouch(false); look(false); if (!told || news.hidden) tell(isTouch ? 'The water is deep here, so you swim.' : 'The water is deep here, so you swim. Shift swims faster.'); }
    }
    const floor = floorOf(place);
    me.up -= WALKER.gravity * dt;
    me.h += me.up * dt;
    if (me.h <= floor || (me.grounded && me.up <= 0)) {
      // Feet follow the ground smoothly, up and down.
      me.h = me.grounded ? me.h + (floor - me.h) * (1 - Math.exp(-dt * 18)) : floor;
      if (me.h < floor - 0.25) me.h = floor - 0.25;
      me.up = 0;
      me.grounded = true;
    }
  }

  function paddle(dt) {
    let turn = 0, ahead = 0;
    for (const code of held) if (KEYS[code]) { turn += KEYS[code][0]; ahead += KEYS[code][1]; }
    if (stick) { turn += Math.abs(stick.dx) < 0.16 ? 0 : stick.dx * 1.1; ahead -= Math.abs(stick.dy) < 0.16 ? 0 : stick.dy * 1.1; }
    const one = (v) => Math.max(-1, Math.min(1, v)), { boat } = rows.now, was = boat.yaw, now = rows.update(dt, { ahead: one(ahead), turn: one(turn) });
    if (now.dips) strokes += 1;
    const seat = inCanoe(boat, CANOE.seat), turned = Math.atan2(Math.sin(boat.yaw - was), Math.cos(boat.yaw - was));
    running = false;
    Object.assign(me, { x: seat.x, y: seat.y, h: view.lakeLevel, speed: Math.abs(now.speed), far: now.far, facing: boat.yaw, grounded: true, wet: false });
    // The view turns with the canoe, and back to its bow when nobody looks elsewhere.
    me.yaw += turned;
    if (last - turnedAt > HANDS_OFF && (me.speed > 0.25 || Math.abs(now.turning) > 0.2)) me.yaw += Math.atan2(Math.sin(boat.yaw - me.yaw), Math.cos(boat.yaw - me.yaw)) * (1 - Math.exp(-dt * 1.3));
  }

  function turn(dx, dy) {
    turnedAt = performance.now();
    if (ride.on) ride.touch(performance.now());
    // Finer movements the closer the view.
    const fine = lens / EYES;
    me.yaw += dx * fine;
    me.tilt = Math.max(-TILT, Math.min((ride.on ? ride.looks !== 'guest' : third) && !glasses ? BACK.tilt : TILT, me.tilt - dy * fine));
  }

  let reading = { place: '', hears: '' };
  // about: { day, hour, progress, warmth, sky }, as the top bar has them.
  function readCards(now, { day, hour, progress, warmth, sky }) {
    if (now < readAt) return;
    readAt = now + 300;
    water = now > lookedAt ? ((lookedAt = now + 1500), nearestWater()) : water;
    const last = path.at(-1);
    if (!last || Math.hypot(last.x - me.x, last.y - me.y) > 0.8) { path.push({ x: me.x, y: me.y }); if (path.length > 900) path.shift(); }
    const { pace } = world.walker, moving = me.speed > 0.3, place = view.footing(me.x, me.y);
    if (rows) ashore = landingOf(rows.now.boat, stands);
    const [ground, how] = rows ? ['Open water', world.weather.type === 'storm' ? 'Rough' : windAt(world, me).speed > 22 ? 'Choppy' : 'Calm'] : footingOf(world, me.x, me.y, place?.deep ?? 0), wind = windAt(world, me);
    const [call] = calls, caller = call && (journal.has({ type: 'animals', kind: call.of.speciesId }) ? `${SPECIES[call.of.speciesId].name} calling` : `${soundOf(call.of.speciesId)} detected`);
    const { loud, says } = ambientAt(world, { water: nearWater, pace: pace || (low ? 3 : 1), moving, call: caller, engine: ride.on ? me.speed : null, afloat: rows ? 'Your paddle' : swims ? 'Your own splashes' : null });
    const { found, all } = journal.count(), minutes = Math.floor(progress * 4) * 15;
    reading = {
      pace: `Pace: ${rest ? (rest.tent ? (rest.until ? 'Asleep' : 'Resting') : 'Sitting (Silent)') : rows ? (moving ? 'Paddling (Quiet)' : 'Drifting (Silent)') : swims ? (!moving ? 'Treading water' : pace === 2 ? 'Swimming fast (Loud)' : 'Swimming (Quiet)') : paceName(low ? 3 : pace, moving)}`,
      stance: `Stance: ${rest?.tent ? 'In the tent [Leave: R]' : rows ? 'In the canoe [Get out: R]' : swims ? 'In deep water' : rest ? 'Seated [Stand: R]' : low ? 'Crouched [Stand: X]' : 'Upright [Crouch: X]'}`,
      ground: `Terrain: ${ground} (${how})`,
      walked: `Distance Explored: ${lengthName(walked)}`, found: `Species Documented: ${found} / ${all}`, score: `${found} / ${all} found`,
      high: `Elev: ${elevationOf(world, me.h, view.lakeLevel)}m`, place: placeName(world, me.x, me.y),
      now: `Day ${day} — ${String(hour % 12 || 12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'} • ${warmth} • ${sky === 'Sunny' ? 'Clear' : sky}`,
      wind: `Wind: ${wind.speed} km/h`, scent: wind.says, risky: Boolean(wind.risky), loud: `Ambient: ${loud} dB`, hears: says,
    };
    if (ride.on) {
      const { gear, photo, sight, ...cards } = ride.cards(`Distance Driven: ${lengthName(driven)}`, world.weather.wet < 0.3);
      Object.assign(reading, cards);
      hud.drive({ gear, photo, sight });
    }
    hud.show(reading);
    trail = rest || ride.on || glasses ? view.trail(0, 0, 0, true) : view.trail(me.x - world.size / 2, me.y - world.size / 2, me.yaw);
    try { localStorage.setItem(WALKED, String(Math.round(walked))); } catch { /* Lasts until the page closes. */ }
  }
  // The same animal where it is now.
  const freshen = (sight) => (world.organisms.some((o) => o.id === sight.id && o.alive) ? view.again(sight) : null);

  // The labels in the scene: what is in sight, who calls, and whose tracks these are.
  function showScene() {
    const half = world.size / 2, name = seen && journal.nameOf(seen);
    if (!name || shot) hud.aim(null);
    else {
      const { point, span, far, type } = seen, at = view.onScreen(point.x + half, point.z + half, point.y);
      const size = Math.min(window.innerHeight * 0.6, Math.max(46, (span / (2 * far * Math.tan((lens * Math.PI) / 360))) * window.innerHeight));
      const watched = seen.id && seen.id === observed, fresh = journal.has(seen) ? name : `${name} • new`;
      // Trees fill the screen, so only their name stands there.
      const place = type === 'trees' ? { x: window.innerWidth / 2, y: window.innerHeight * ((ride.on ? ride.away : third) && !glasses ? 0.34 : 0.45) } : { ...at, wide: size * (type === 'animals' ? 1.15 : 0.9), high: size * 0.85 };
      const look = isTouch ? ['', ''] : [glasses ? '' : type === 'animals' && far > 7 ? '[B] Use Binoculars' : '', `${watched ? 'Stop observing' : 'Observe'} (E) • Photo (F)`];
      hud.aim(place, [fresh, ...look]);
    }
    hud.hear(shot ? [] : calls.map(({ of, x, y }) => {
      const at = view.onScreen(x, y), known = journal.has({ type: 'animals', kind: of.speciesId });
      return { x: at.ahead ? at.x : at.x < window.innerWidth / 2 ? 0 : window.innerWidth, y: Math.max(window.innerHeight * 0.3, Math.min(window.innerHeight * 0.62, at.y - 30)), name: known ? SPECIES[of.speciesId].name : soundOf(of.speciesId), far: Math.round(Math.hypot(x - me.x, y - me.y) * METRES) };
    }));
    const shows = trail && !shot && !(seen && seen.type !== 'trees');
    if (!shows) { hud.follow(null); return; }
    const age = world.clock.tick - trail.tick, heading = directionOf(Math.PI - trail.heading).split('-').map((word) => word[0].toUpperCase()).join('');
    hud.follow(view.onScreen(trail.x + half, trail.z + half, trail.h), [`${age < 4 ? 'Fresh Tracks' : 'Old Tracks'}: ${SPECIES[trail.speciesId].name}`, `(Heading ${heading})`, isTouch ? 'Tap Observe to inspect' : 'Press [E] to Inspect']);
  }

  // Once per frame, before the world is drawn.
  function update(now, about) {
    if (!on) return;
    // Nothing moves behind the curtain.
    const dt = view.settled ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    move(dt);
    const { walker } = world;
    walker.x = Math.floor(me.x);
    walker.y = Math.floor(me.y);
    walker.pace = ride.on && ride.now.horn ? 2 : me.speed < 0.3 ? 0 : ride.on ? 4 : running ? 2 : low || glasses ? 3 : 1;
    waitOn();
    noticeStartled(now);
    tendCamp();
    const drop = rows ? WALKER.eyes - WALKER.paddles : swims ? WALKER.sinks : rest ? WALKER.sits : low ? WALKER.crouches : 0;
    sunk = calm.matches ? drop : sunk + (drop - sunk) * (1 - Math.exp(-dt * 9));
    const wide = glasses ? zoom : EYES;
    lens = calm.matches || Math.abs(wide - lens) < 0.1 ? wide : lens + (wide - lens) * (1 - Math.exp(-dt * 11));
    const bob = calm.matches || !me.grounded || rows ? 0 : swims ? Math.sin(now / 620) * 0.02 : Math.sin(me.step * 4.4) * 0.022 * Math.min(1, me.speed);
    const goal = rest?.tent ? WALKER.tentFrom : glasses ? 0 : ride.on ? ride.away : third ? back + (rows ? 0.9 : 0) : 0;
    away = calm.matches || Math.abs(goal - away) < 0.01 ? goal : away + (goal - away) * (1 - Math.exp(-dt * 7));
    view.look({
      // Whoever takes a picture is not in it.
      shot,
      drive: ride.on ? ride.now : null,
      outing: ride.on ? null : { rows: rows?.now ?? null, camp, lit: isLit() },
      x: me.x, y: me.y, lens, h: me.h + WALKER.eyes - sunk + bob * (1 - Math.min(1, away)), yaw: me.yaw, tilt: me.tilt, away,
      body: { h: me.h, facing: me.facing, speed: me.speed, far: me.far, running: walker.pace === 2, grounded: me.grounded && !swims && !rows, swims, level: view.lakeLevel, wet: me.wet && !swims, crouched: low, lit: isLit(), seated: Boolean(rest) || ride.on, watching: Boolean(observed) || (ride.on && glasses) },
    });
    if (me.far) onMoved(me.far * METRES, ride.on);
    if (ride.on) driven += me.far * METRES;
    else if (me.far) walked += me.far * METRES;
    if (!curtain.hidden && view.settled && now > curtainAt) { curtain.classList.add('open'); if (now > curtainAt + 700) curtain.hidden = true; }
    readCards(now, about);
    seeDark(about.hour + about.progress);
    seen = view.ahead(glasses ? WALKER.glasses.observes : WALKER.observes);
    // Animals in plain view need no pointing at, unless something else is.
    if (now > spottedAt) { spottedAt = now + 250; spotted = view.inView(glasses ? WALKER.glasses.observes : 34); }
    else if (spotted) spotted = freshen(spotted);
    if (spotted && (!seen || (seen.type === 'trees' && seen.far > 5))) seen = spotted;
    calls = calls.filter((call) => call.until > now && call.of.alive);
    if (listening && (now > listening || me.speed > 0.4)) {
      if (now > listening && !calls.length) tell(`Only ${reading.hears.toLowerCase()} to be heard here.`);
      listening = 0;
    }
    root.classList.toggle('listening', Boolean(listening));
    if (!isTouch) hud.press({ listen: Boolean(listening), map: map.on });
    const marks = [water, ...calls, ...sightings.values(), ...view.rests.map((spot, i) => ({ id: `rest-${i}`, icon: 'bench', x: spot.x, y: spot.y, className: 'rest' })), ...(ride.on ? [] : view.canoes.map(({ x, y }, i) => rows?.now.boat === view.canoes[i] ? null : { id: `canoe-${i}`, icon: 'canoe', x, y, className: 'canoe' })), camp.tent && { id: 'tent', icon: 'tent', ...doorOf(camp.tent), className: 'camp' }, !camp.tent && camp.fire?.lit && { id: 'fire', icon: 'fire', x: camp.fire.x, y: camp.fire.y, className: 'camp' }].filter((mark) => mark && Math.hypot(mark.x - me.x, mark.y - me.y) > 1.2);
    hud.compass.update(me, marks);
    map.update(ride.on ? { ...me, yaw: me.facing } : me, ride.on ? [...marks, ...road.zones.map((zone) => ({ x: zone.x + 0.5, y: zone.y + 0.5, className: 'sight', name: zone.name }))] : marks, path, reading.place, ride.on ? road.dots : null);
    showScene();
    if (helpUntil && now > helpUntil) showHelp(false);
    const offer = whatNext();
    sit.hidden = !offer;
    if (offer && sit.textContent !== offer) sit.textContent = offer;
    if (!news.hidden && now > told) news.hidden = true;
  }

  // What the button above the middle of the bottom says, or nothing.
  function whatNext() {
    if (rest || glasses || ride.on || !camps.hidden) return null;
    if (rows) return ashore ? (isTouch ? 'Step ashore' : 'Press R to step ashore') : isTouch ? 'Get out and swim' : null;
    if (tentNear()) return isTouch ? 'Go into the tent' : 'Press R to go into the tent';
    if (canoeNear()) return isTouch ? 'Get into the canoe' : 'Press R to get into the canoe';
    return restNear() ? (isTouch ? 'Sit down' : `Press ${canSit() ? 'E' : 'R'} to sit down`) : null;
  }

  const lock = () => {
    // In the jeep the mouse stays free for the buttons, and dragging looks around.
    if (isTouch || ride.on || !canvas.requestPointerLock) return;
    // Refused when it was let go a moment ago. Dragging still looks around then.
    Promise.resolve(canvas.requestPointerLock()).catch(() => {});
  };

  // The closest place with some room around it, so that no walk begins with a face full of leaves.
  function clearing(near) {
    const trunks = view.trunks(), spots = [];
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) spots.push({ x: near.x + dx, y: near.y + dy, far: Math.hypot(dx, dy) });
    const open = ({ x, y }) => isWalkable(world, x, y) && (footing(x + 0.5, y + 0.5)?.deep === 0) && trunks.every((trunk) => Math.hypot(trunk.x - x - 0.5, trunk.y - y - 0.5) > 2.2);
    return spots.sort((a, b) => a.far - b.far).find(open) ?? near;
  }

  // Draws the curtain first, as getting ready takes a moment. asRide: in the jeep instead of on
  // foot. The answer is false where that is not possible.
  let opening = false;
  async function open(next, from, asRide = false) {
    if (on || opening) return true;
    opening = true;
    curtain.querySelector('b').textContent = asRide ? 'The jeep is on its way' : 'Stepping into the forest';
    curtain.classList.remove('open');
    curtain.hidden = root.hidden = false;
    document.body.classList.add('walking');
    // Two frames, so that it is on the screen. A hidden page has none.
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); setTimeout(done, 250); });
    const went = start(next, from, asRide);
    if (!went) { root.hidden = curtain.hidden = true; document.body.classList.remove('walking'); }
    opening = false;
    return went;
  }
  function start(next, from, asRide = false) {
    if (on) return true;
    world = next;
    road = asRide ? view.planRide() : null;
    if (asRide && !road) return false;
    const near = nearestWalkable(world, { x: Math.floor(from.x), y: Math.floor(from.y) });
    if (!near) return false;
    const at = clearing(near);
    on = true;
    held.clear();
    stick = swipe = drag = seen = observed = shot = rest = pinch = water = spotted = trail = null;
    calls = [];
    path.length = 0;
    readAt = lookedAt = spottedAt = listening = 0;
    map.toggle(world, false);
    low = false;
    dark = false;
    chosen = null;
    sunk = 0;
    lens = EYES;
    look(false);
    crouch(false);
    sightings.clear();
    moods.clear();
    warning = null;
    waits.hidden = camps.hidden = true;
    swims = false;
    rows = ashore = null;
    camp = { fire: null, tent: null };
    root.classList.remove('rowing');
    if (!isTouch) hud.row(false);
    showHelp(false);
    news.hidden = true;
    Object.assign(me, { x: at.x + 0.5, y: at.y + 0.5, up: 0, tilt: third ? -0.14 : -0.04, yaw: from.yaw, facing: from.yaw, far: 0, grounded: true, step: 0, speed: 0 });
    away = third ? back : 0;
    me.h = view.footing(me.x, me.y)?.h ?? 0;
    setWalker(world, { x: at.x, y: at.y, pace: 0, alive: true });
    last = performance.now();
    driven = 0;
    if (road) ride.begin(world, road, me);
    if (road) Object.assign(world.walker, { drives: true, x: Math.floor(me.x), y: Math.floor(me.y) });
    root.classList.toggle('riding', ride.on);
    if (ride.on) away = ride.away;
    crouchButton.hidden = campButton.hidden = ride.on;
    jumpButton.hidden = false;
    showRide();
    showSwap();
    curtainAt = last + 250;
    view.setWalking(true, null, road);
    // Most walks begin on the footpath.
    const path0 = !ride.on && view.pathNear(me.x, me.y, 16);
    if (path0 && footing(path0.x, path0.y)?.deep === 0 && !blocked(path0.x, path0.y)) Object.assign(me, { x: path0.x, y: path0.y, yaw: path0.yaw, facing: path0.yaw, h: view.footing(path0.x, path0.y).h });
    onToggle(true);
    if (ride.own) tell(isTouch ? HOW : `${HOW} Press H for all keys.`);
    else if (ride.on) tell(isTouch ? 'The driver knows the way. Swipe to look around.' : 'The driver knows the way. Drag to look around, and press H for all keys.');
    else if (!isTouch) tell('Press H for all keys. C looks through your own eyes, and Space jumps.');
    lock();
    return true;
  }

  function stop() {
    if (!on) return;
    on = false;
    rest = rows = null;
    swims = false;
    ride.end();
    setWalker(world, null);
    root.hidden = true;
    document.body.classList.remove('walking');
    locks = false;
    if (document.pointerLockElement) document.exitPointerLock();
    view.setWalking(false, me);
    view.trail(0, 0, 0, true);
    onObserve(null);
    onToggle(false);
  }

  window.addEventListener('keydown', (event) => {
    if (!on || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.code === 'Escape') { if (!camps.hidden) closeCamp(); else if (map.on) openMap(); else if (glasses) look(false); else stop(); }
    else if (ride.on && GEARS[event.code]) { if (!event.repeat) ride.gear(GEARS[event.code]); }
    else if (ride.on && event.code === 'KeyT') { if (!event.repeat) swapWheel(); }
    else if (ride.own && event.code === 'KeyQ') { if (!event.repeat) ride.honk(); }
    else if (ride.own && event.code === 'Space') held.add('Space');
    else if (ride.on && !ride.own && ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'].includes(event.code)) { if (!event.repeat) ride.faster(['KeyW', 'ArrowUp'].includes(event.code) ? 1 : -1); }
    else if (ride.on && ['KeyR', 'Space'].includes(event.code)) { if (!event.repeat) ride.stop(); }
    else if (event.code === 'KeyT') { if (!event.repeat) light(); }
    else if (event.code === 'KeyX' || event.code === 'KeyZ') { if (!event.repeat) crouch(); }
    else if (event.code === 'KeyB') { if (!event.repeat) look(); }
    else if (event.code === 'KeyL') { if (!event.repeat) listen(); }
    else if (event.code === 'KeyM') { if (!event.repeat) openMap(); }
    else if (event.code === 'KeyR') { if (!event.repeat) use(); }
    else if (event.code === 'KeyK') { if (!event.repeat) openCamp(); }
    else if (!camps.hidden && ['Digit1', 'Numpad1', 'Digit2', 'Numpad2'].includes(event.code)) { if (!event.repeat) { if (event.code.endsWith('1')) lightFire(); else pitch(); } }
    else if (event.code === 'KeyH') { if (!event.repeat) showHelp(help.hidden); }
    else if (event.code === 'Space') { if (!event.repeat) jump(); }
    else if (event.code === 'KeyE') { if (!event.repeat) observe(); }
    else if (event.code === 'KeyF') { if (!event.repeat) shoot(); }
    else if (event.code === 'KeyJ') { if (!event.repeat) openJournal(); }
    else if (event.code === 'KeyC') { if (!event.repeat) turnView(); }
    else if (KEYS[event.code] || event.code.startsWith('Shift')) held.add(event.code);
    else return;
    event.preventDefault();
    // Space would press whichever button was used last.
    document.activeElement?.blur?.();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  document.addEventListener('pointerlockchange', () => {
    const mine = document.pointerLockElement === canvas;
    if (mine) lockedAt = performance.now();
    // Esc lets go of the mouse without a key press of its own. Leaving the window does so too.
    else if (on && locks && document.hasFocus() && performance.now() - lockedAt > 200) stop();
    locks = mine;
  });
  document.addEventListener('mousemove', (event) => { if (on && locks) turn(event.movementX * TURN, event.movementY * TURN); });

  // Closer and closer, until it is through their eyes, and back out again.
  canvas.addEventListener('wheel', (event) => {
    if (!on) return;
    event.preventDefault();
    if (glasses) { zoomBy(Math.exp(Math.sign(event.deltaY) * 0.16)); return; }
    if (ride.on) { ride.zoom(Math.exp(Math.sign(event.deltaY) * 0.13)); return; }
    if (!third) { if (event.deltaY > 0) { back = BACK.least; change(true); } return; }
    const next = back * Math.exp(Math.sign(event.deltaY) * 0.13);
    if (next < BACK.least) { back = BACK.usual; change(false); } else back = Math.min(BACK.most, next);
  }, { passive: false });

  function letGo() {
    stick = null;
    knob.style.transform = '';
    pad.classList.remove('held');
    Object.assign(pad.style, { left: '', top: '' });
  }
  const zoomBy = (times) => { zoom = Math.max(WALKER.glasses.least, Math.min(WALKER.glasses.most, zoom * times)); };
  canvas.addEventListener('pointerdown', (event) => {
    if (!on) return;
    if (event.pointerType !== 'touch') {
      if (!locks) { drag = { id: event.pointerId, x: event.clientX, y: event.clientY }; lock(); }
      return;
    }
    // The left thumb walks, and the right one looks around.
    const { width } = canvas.getBoundingClientRect();
    // Two fingers that have not begun to walk zoom instead, through the binoculars.
    const first = swipe ?? (stick && Math.hypot(stick.dx, stick.dy) < 0.12 ? stick : null);
    if (first && !pinch && ((ride.on && !ride.own) || !(first === swipe && event.clientX < width * 0.45))) {
      pinch = { a: { id: first.id, x: first.x, y: first.y }, b: { id: event.pointerId, x: event.clientX, y: event.clientY } };
      pinch.far = Math.hypot(pinch.a.x - pinch.b.x, pinch.a.y - pinch.b.y);
      if (first === stick) letGo();
      swipe = null;
      return;
    }
    if (event.clientX < width * 0.45 && !stick && (!ride.on || ride.own)) {
      stick = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      Object.assign(pad.style, { left: `${event.clientX}px`, top: `${event.clientY}px` });
      pad.classList.add('held');
    } else swipe ??= { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  window.addEventListener('pointermove', (event) => {
    if (!on) return;
    const finger2 = pinch && [pinch.a, pinch.b].find((f) => f.id === event.pointerId);
    if (finger2) {
      finger2.x = event.clientX;
      finger2.y = event.clientY;
      const far = Math.hypot(pinch.a.x - pinch.b.x, pinch.a.y - pinch.b.y), times = pinch.far / Math.max(20, far);
      if (!glasses && times < 0.85) { look(true); zoom = WALKER.glasses.most; pinch.far = far; }
      else if (glasses && times > 1.12 && zoom >= WALKER.glasses.most) { look(false); pinch.far = far; }
      else if (glasses) { zoomBy(times); pinch.far = far; }
      return;
    }
    if (stick?.id === event.pointerId) {
      const dx = event.clientX - stick.x, dy = event.clientY - stick.y, far = Math.max(STICK, Math.hypot(dx, dy));
      stick.dx = dx / far;
      stick.dy = dy / far;
      knob.style.transform = `translate(${stick.dx * STICK}px, ${stick.dy * STICK}px)`;
      return;
    }
    const finger = [swipe, drag].find((f) => f?.id === event.pointerId);
    if (!finger || locks) return;
    turn((event.clientX - finger.x) * SWIPE, (event.clientY - finger.y) * SWIPE);
    finger.x = event.clientX;
    finger.y = event.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (event) => {
    if (pinch && [pinch.a.id, pinch.b.id].includes(event.pointerId)) pinch = null;
    if (stick?.id === event.pointerId) letGo();
    if (swipe?.id === event.pointerId) swipe = null;
    if (drag?.id === event.pointerId) drag = null;
  });

  return { get on() { return on; }, get third() { return third; }, get riding() { return ride.on; }, get engine() { return ride.on ? { speed: me.speed, on: !listening && !ride.quiet, horn: ride.now.horn } : null; }, get place() { return me; }, get resting() { return Boolean(rest); },
    // How long an hour lasts: short for someone who sits and waits, until the moment comes.
    get hour() { return !rest?.until ? WALKER.hour : rest.near ? WALKER.watchHour : WALKER.restHour; },
    // Water and fire that can be heard: how often a paddle went in, whether someone swims, and the fire.
    get camp() { return camp; }, get splashes() { return rows ? strokes : null; }, get swims() { return swims; },
    get fire() { return on && camp.fire?.lit ? { far: Math.hypot(camp.fire.x - me.x, camp.fire.y - me.y), side: Math.sin(Math.atan2(camp.fire.x - me.x, me.y - camp.fire.y) - me.yaw) } : null; },
    // What a step sounds like here.
    get ground() { return soundOfStep(world, me.x, me.y); },
    // Changes at each sight along the road.
    get cue() { return ride.on ? ride.sight : null; },
    get warning() { return warning; },
    heard, get listening() { return Boolean(listening); }, set water(far) { nearWater = far; }, open, stop, update, drawn };
}
