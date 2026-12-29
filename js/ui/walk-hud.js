import { createCompass } from './compass.js';
import { walkIcon } from './walk-icons.js';

const el = (tag, className = '', ...children) => {
  const node = Object.assign(document.createElement(tag), { className });
  node.append(...children);
  return node;
};
const write = (node, words) => { if (node.textContent !== words) node.textContent = words; };
// The nearest a label comes to the edges of the screen, in dots.
const EDGE = 24;

// Everything on the screen of a forest walk but the buttons for thumbs. acts: what the bar
// at the bottom does. It only shows what it is told.
export function createWalkHud({ touch, acts }) {
  const lines = {};
  const text = (name, tag = 'span', className = '') => (lines[name] = el(tag, className));
  const card = (className, icon, ...children) => el('div', `wh-card ${className}`, walkIcon(icon), el('div', '', ...children));

  const compass = createCompass();
  const left = el('div', 'wh-left',
    card('wh-brand', 'sprig', Object.assign(el('b'), { textContent: 'Micro World' }), text('mode')),
    el('div', 'wh-card wh-body', el('div', 'wh-row', el('span', 'wh-who', walkIcon('hiker'), walkIcon('jeep')), el('div', '', text('pace', 'b'), text('stance'), text('ground'))), el('div', 'wh-found', text('walked', 'b'), text('found'))));
  const middle = el('div', 'wh-card wh-way', el('div', 'wh-strip', compass.root), el('div', 'wh-place', text('high'), text('place', 'b')), text('now'));
  const wind = card('wh-wind', 'wind', text('wind', 'b'), text('scent')), sound = card('wh-sound', 'waves', text('loud', 'b'), text('hears'));
  const right = el('div', 'wh-right', wind, sound);

  // Labels in the scene itself.
  const frame = el('div', 'wh-frame', ...['tl', 'tr', 'bl', 'br'].map((corner) => el('i', corner)));
  const sight = el('p', 'wh-sight', text('sight', 'b'), text('sightMore'), text('sightLess'));
  sight.setAttribute('role', 'status');
  const calls = [0, 1, 2].map(() => {
    const name = el('b'), far = el('span');
    return { root: el('p', 'wh-call', walkIcon('speaker'), el('span', '', name, far)), name, far };
  });
  const tracks = card('wh-tracks', 'prints', text('tracks', 'b'), text('tracksMore'), text('tracksPress'));
  const scene = [frame, sight, tracks, ...calls.map((call) => call.root)];
  for (const node of scene) node.hidden = true;

  const BAR = [
    ['walker', 'Movement', 'WASD / Shift to jog', null, 'foot'], ['boot', 'Crouch / Stealth', '(X)', 'crouch', 'foot'],
    ['canoe', 'Paddle', 'W S / Turn: A D', null, 'row'], ['canoe', 'Get Out (R)', 'Ashore or swim', 'ashore', 'row'],
    ['jeep', 'Drive', 'WASD / Space to brake', null, 'own'], ['speaker', 'Horn (Q)', 'Clears the way', 'horn', 'own'],
    ['jeep', 'Speed', '(1) (2) (3)', null, 'guest'], ['stop', 'Stop for Photo (R)', 'Drive on: R', 'halt', 'guest'], ['eye', 'Change View (C)', 'Seat / Behind / Free', 'view', 'jeep'], null,
    ['binoculars', 'Binoculars (B)', 'Zoom 4x / 8x', 'look'], ['camera', 'Field Camera (F)', 'Photo', 'shoot'], ['speaker', 'Listen / Audio Focus', '(L)', 'listen'],
    ['tent', 'Camp (K)', 'Fire / Tent', 'camp', 'foot'],
    ['map', 'Topo Map & Compass', '(M)', 'map'], ['journal', 'Field Journal (J)', 'found', 'journal'], null, ['door', 'Return to Sky', '(Esc)', 'leave'],
  ];
  const keys = {};
  const bar = el('div', 'wh-bar', ...BAR.map((item) => {
    if (!item) return el('hr');
    const [icon, name, more, act, only] = item, note = Object.assign(el('span'), { textContent: more });
    const key = el(act ? 'button' : 'div', act === 'leave' ? 'walk-leave' : '', walkIcon(icon), el('span', '', Object.assign(el('b'), { textContent: name }), note));
    if (only) key.dataset.only = only;
    if (act) {
      Object.assign(key, { type: 'button', title: name });
      key.addEventListener('click', () => { key.blur(); acts[act](); });
      keys[act] = { key, note };
    }
    return key;
  }));

  // How fast the jeep goes.
  const gears = {};
  const gearbox = el('div', 'wh-gears', ...[['pause', 'Pause'], ['slow', 'Slow'], ['cruise', 'Cruise']].map(([id, name]) => {
    const key = Object.assign(el('button'), { type: 'button', textContent: name });
    key.addEventListener('click', () => { key.blur(); acts.gear(id); });
    return (gears[id] = key);
  }));
  const halt = Object.assign(el('button', 'wh-halt', walkIcon('camera'), el('span')), { type: 'button' });
  halt.addEventListener('click', () => { halt.blur(); acts.halt(); });
  // Who drives.
  const wheel = Object.assign(el('button', 'wh-wheel', walkIcon('jeep'), el('span')), { type: 'button' });
  wheel.addEventListener('click', () => { wheel.blur(); acts.wheel(); });
  gearbox.append(halt, wheel);
  gearbox.hidden = true;

  // Shows only the keys that do something just now.
  function only(now) { for (const key of bar.children) if (key.dataset.only) key.hidden = !now[key.dataset.only]; }

  // Puts a label at a place on the screen, and keeps all of it in view.
  function put(node, x, y, { over = false } = {}) {
    node.hidden = false;
    const { offsetWidth: w, offsetHeight: h } = node, { innerWidth: wide, innerHeight: high } = window;
    const left = Math.max(EDGE, Math.min(wide - w - EDGE, x - (over ? w / 2 : 0))), under = touch ? EDGE : left < 300 ? 240 : left + w > wide - 240 ? 166 : Math.abs(x - wide / 2) < 240 + w / 2 ? 122 : EDGE, top = Math.max(under, Math.min(high - h - (touch ? EDGE : 100), over ? y - h : y));
    node.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  return {
    parts: [left, middle, right, gearbox, ...scene, ...(touch ? [] : [bar])],
    compass,
    // What stands in the cards. Only what is given changes.
    show(words) {
      for (const [name, value] of Object.entries(words)) if (lines[name]) write(lines[name], value);
      if (words.risky !== undefined) wind.classList.toggle('risky', words.risky);
      if (words.score !== undefined) write(keys.journal.note, words.score);
    },
    // Whether they sit in the jeep, and what its driver does.
    ride(on, own = false) {
      gearbox.hidden = !on;
      for (const key of [...Object.values(gears), halt]) key.hidden = own;
      write(wheel.lastChild, own ? 'Let the driver drive (T)' : 'Drive yourself (T)');
      write(lines.mode, on ? 'Jeep safari — Field naturalist mode' : 'Forest walk — Field naturalist mode');
      only({ foot: !on, jeep: on, guest: on && !own, own });
    },
    // Whether they sit in a canoe.
    row(on) { only({ foot: !on, row: on }); },
    drive({ gear, photo, sight }) {
      for (const [id, key] of Object.entries(gears)) key.setAttribute('aria-pressed', String(!photo && id === gear));
      halt.setAttribute('aria-pressed', String(photo));
      halt.classList.toggle('now', sight);
      write(halt.lastChild, photo ? 'Drive on' : 'Stop for photo');
    },
    press(states) { for (const [act, on] of Object.entries(states)) keys[act].key.setAttribute('aria-pressed', String(on)); },
    // at: { x, y, wide, high } on the screen, or null.
    aim(at, words) {
      frame.hidden = !at?.wide;
      if (!at || !words) { sight.hidden = true; frame.hidden = true; return; }
      const [name, more, less = ''] = words;
      write(lines.sight, name); write(lines.sightMore, more); write(lines.sightLess, less);
      if (at.wide) Object.assign(frame.style, { width: `${Math.round(at.wide)}px`, height: `${Math.round(at.high)}px`, transform: `translate(${Math.round(at.x - at.wide / 2)}px, ${Math.round(at.y - at.high / 2)}px)` });
      put(sight, at.x, at.y - (at.high ?? 0) / 2 - 8, { over: true });
    },
    // list: up to three of { x, y, name, far }.
    hear(list) {
      calls.forEach((call, i) => {
        const one = list[i];
        if (!one) { call.root.hidden = true; return; }
        write(call.name, one.name); write(call.far, `(${one.far}m)`);
        put(call.root, one.x, one.y);
      });
    },
    follow(at, words) {
      if (!at) { tracks.hidden = true; return; }
      [lines.tracks.textContent, lines.tracksMore.textContent, lines.tracksPress.textContent] = words;
      put(tracks, at.x + 34, at.y - 40);
    },
  };
}
