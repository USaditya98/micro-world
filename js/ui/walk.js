import { WALKER } from '../data/walker.js';
import { setWalker } from '../simulation/walker.js';
import { isWalkable, nearestWalkable } from '../world/grid.js';
import { setIcon } from './icons.js';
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
const KEY = 'micro-world-walk-view';
// Length of the thumb's way on the joystick, in dots.
const STICK = 52;

// The Human Forest View: the same living world, seen by someone walking in it. Either from
// just behind them or through their own eyes.
// onObserve is told which animal was chosen, or null. onToggle is told when it begins and ends.
export function createWalk({ root, canvas, view, nameOf, onObserve, onToggle }) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Set();
  let world = null, on = false, running = false, last = 0, seen = null, observed = null;
  let stick = null, swipe = null, drag = null, locks = false, lockedAt = 0;
  const me = { x: 0, y: 0, h: 0, up: 0, yaw: 0, tilt: 0, grounded: true, step: 0, speed: 0, wet: false, facing: 0, far: 0 };
  // How far behind the camera should be, and is. 0 is through their own eyes.
  let third = true, back = BACK.usual, away = 0;
  try { third = localStorage.getItem(KEY) !== 'eyes'; } catch { /* From behind, then. */ }

  const status = el('p', { className: 'walk-status' });
  const prompt = el('p', { className: 'walk-prompt', hidden: true });
  prompt.setAttribute('role', 'status');
  const press = (text, className, act) => {
    const button = el('button', { type: 'button', className, textContent: text });
    button.addEventListener('click', act);
    return button;
  };
  const leave = el('button', { type: 'button', className: 'walk-leave' });
  setIcon(leave, 'close', 'Return to the ecosystem view (Esc)');
  leave.addEventListener('click', () => stop());
  const swap = el('button', { type: 'button', className: 'walk-leave walk-swap' });
  const showSwap = () => setIcon(swap, third ? 'eye' : 'person', third ? 'See through their eyes (C)' : 'See them from behind (C)');
  function change(on) {
    third = on;
    root.classList.toggle('behind', third);
    if (third) me.tilt = Math.min(me.tilt, BACK.tilt);
    showSwap();
    try { localStorage.setItem(KEY, third ? 'behind' : 'eyes'); } catch { /* Lasts until the page closes. */ }
  }
  showSwap();
  root.classList.toggle('behind', third);
  swap.addEventListener('click', () => { change(!third); swap.blur(); });
  const knob = el('i'), pad = el('div', { className: 'walk-stick' }, knob);
  pad.setAttribute('aria-hidden', 'true');
  const help = el('p', { className: 'walk-help' });
  help.innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk <kbd>Shift</kbd> run <kbd>Space</kbd> jump <kbd>E</kbd> observe <kbd>C</kbd> camera <kbd>Esc</kbd> leave';
  const buttons = el('div', { className: 'walk-buttons' }, press('Observe', '', () => observe()), press('Jump', '', () => jump()));
  root.append(el('div', { className: 'walk-top' }, status, swap, leave), el('i', { className: 'walk-aim' }), prompt, ...(isTouch ? [pad, buttons] : [help]));

  const jump = () => { if (me.grounded) { me.up = WALKER.jump; me.grounded = false; } };
  function observe() {
    observed = seen && seen !== observed ? seen : null;
    onObserve(observed);
  }

  // Ground under a point, or null where nobody can stand.
  function footing(x, y) {
    const place = view.footing(x, y);
    if (!place || place.deep > WALKER.depth) return null;
    return place;
  }
  const blocked = (x, y) => view.trunks().some((trunk) => {
    const near = trunk.r + WALKER.body, now = Math.hypot(trunk.x - x, trunk.y - y);
    // Whoever is inside one already may always step out.
    return now < near && now < Math.hypot(trunk.x - me.x, trunk.y - me.y);
  });
  function step(dx, dy) {
    const far = Math.hypot(dx, dy);
    if (!far) return false;
    const next = footing(me.x + dx, me.y + dy);
    if (!next || blocked(me.x + dx, me.y + dy)) return false;
    // Judged a little ahead, so that small bumps do not stop anyone.
    const ahead = footing(me.x + (dx / far) * 0.3, me.y + (dy / far) * 0.3);
    const here = footing(me.x, me.y);
    if (here && next.h > me.h + 0.02 && ((ahead ?? next).h - here.h) / 0.3 > WALKER.climbs) return false;
    me.x += dx;
    me.y += dy;
    return true;
  }

  const face = (way, much) => { me.facing += Math.atan2(Math.sin(way - me.facing), Math.cos(way - me.facing)) * (1 - Math.exp(-much)); };

  function move(dt) {
    let side = 0, ahead = 0;
    for (const code of held) if (KEYS[code]) { side += KEYS[code][0]; ahead += KEYS[code][1]; }
    if (stick) { side += stick.dx; ahead -= stick.dy; }
    const push = Math.hypot(side, ahead);
    const strength = Math.min(1, push);
    // The far end of the joystick runs.
    running = strength > 0 && (held.has('ShiftLeft') || held.has('ShiftRight') || (stick && push > 0.95));
    const goal = strength * (running ? WALKER.runs : WALKER.walks) * (me.wet ? WALKER.wades : 1);
    me.speed += (goal - me.speed) * (1 - Math.exp(-dt * 10));
    me.far = 0;
    if (push > 0.05) {
      const way = Math.atan2(side, ahead) + me.yaw, far = me.speed * dt;
      const dx = Math.sin(way) * far, dy = -Math.cos(way) * far;
      // Slides along whatever is in the way.
      if (step(dx, dy) || step(dx, 0) || step(0, dy)) { me.step += far; me.far = far; }
      else me.speed = 0;
      face(way, dt * 9);
    } else if (away < 0.5 || observed) face(me.yaw, dt * 5);
    const place = footing(me.x, me.y) ?? view.footing(me.x, me.y);
    if (!place) return;
    me.wet = place.deep > 0.08;
    me.up -= WALKER.gravity * dt;
    me.h += me.up * dt;
    if (me.h <= place.h || (me.grounded && me.up <= 0)) {
      // Feet follow the ground smoothly, up and down.
      me.h = me.grounded ? me.h + (place.h - me.h) * (1 - Math.exp(-dt * 18)) : place.h;
      if (me.h < place.h - 0.25) me.h = place.h - 0.25;
      me.up = 0;
      me.grounded = true;
    }
  }

  function turn(dx, dy) {
    me.yaw += dx;
    me.tilt = Math.max(-TILT, Math.min(third ? BACK.tilt : TILT, me.tilt - dy));
  }

  // Once per frame, before the world is drawn.
  function update(now, clock, sky) {
    if (!on) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    move(dt);
    const { walker } = world;
    walker.x = Math.floor(me.x);
    walker.y = Math.floor(me.y);
    walker.pace = me.speed < 0.3 ? 0 : running ? 2 : 1;
    const bob = calm.matches || !me.grounded ? 0 : Math.sin(me.step * 4.4) * 0.022 * Math.min(1, me.speed);
    const goal = third ? back : 0;
    away = calm.matches || Math.abs(goal - away) < 0.01 ? goal : away + (goal - away) * (1 - Math.exp(-dt * 7));
    view.look({
      x: me.x, y: me.y, h: me.h + WALKER.eyes + bob * (1 - Math.min(1, away)), yaw: me.yaw, tilt: me.tilt, away,
      body: { h: me.h, facing: me.facing, speed: me.speed, far: me.far, running: walker.pace === 2, grounded: me.grounded, wet: me.wet, watching: Boolean(observed) },
    });
    status.textContent = `${clock}, ${sky}`;
    seen = view.ahead(WALKER.observes);
    const name = seen && nameOf(seen);
    prompt.hidden = !name;
    const words = !name ? '' : seen === observed ? `${isTouch ? 'Tap Observe' : 'Press E'} to stop observing` : `${isTouch ? 'Tap Observe' : 'Press E'} to observe the ${name}`;
    if (prompt.textContent !== words) prompt.textContent = words;
  }

  const lock = () => {
    if (isTouch || !canvas.requestPointerLock) return;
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

  function start(next, from) {
    if (on) return;
    world = next;
    const near = nearestWalkable(world, { x: Math.floor(from.x), y: Math.floor(from.y) });
    if (!near) return;
    const at = clearing(near);
    on = true;
    held.clear();
    stick = swipe = drag = seen = observed = null;
    Object.assign(me, { x: at.x + 0.5, y: at.y + 0.5, up: 0, tilt: third ? -0.14 : -0.04, yaw: from.yaw, facing: from.yaw, far: 0, grounded: true, step: 0, speed: 0 });
    away = third ? back : 0;
    me.h = view.footing(me.x, me.y)?.h ?? 0;
    setWalker(world, { x: at.x, y: at.y, pace: 0, alive: true });
    last = performance.now();
    root.hidden = false;
    document.body.classList.add('walking');
    view.setWalking(true);
    onToggle(true);
    lock();
  }

  function stop() {
    if (!on) return;
    on = false;
    setWalker(world, null);
    root.hidden = true;
    document.body.classList.remove('walking');
    locks = false;
    if (document.pointerLockElement) document.exitPointerLock();
    view.setWalking(false, me);
    onObserve(null);
    onToggle(false);
  }

  window.addEventListener('keydown', (event) => {
    if (!on || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.code === 'Escape') stop();
    else if (event.code === 'Space') { if (!event.repeat) jump(); }
    else if (event.code === 'KeyE') { if (!event.repeat) observe(); }
    else if (event.code === 'KeyC') { if (!event.repeat) change(!third); }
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
    if (!third) { if (event.deltaY > 0) { back = BACK.least; change(true); } return; }
    const next = back * Math.exp(Math.sign(event.deltaY) * 0.13);
    if (next < BACK.least) { back = BACK.usual; change(false); } else back = Math.min(BACK.most, next);
  }, { passive: false });

  canvas.addEventListener('pointerdown', (event) => {
    if (!on) return;
    if (event.pointerType !== 'touch') {
      if (!locks) { drag = { id: event.pointerId, x: event.clientX, y: event.clientY }; lock(); }
      return;
    }
    // The left thumb walks, and the right one looks around.
    const { width } = canvas.getBoundingClientRect();
    if (event.clientX < width * 0.45 && !stick) {
      stick = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      Object.assign(pad.style, { left: `${event.clientX}px`, top: `${event.clientY}px` });
      pad.classList.add('held');
    } else swipe ??= { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  window.addEventListener('pointermove', (event) => {
    if (!on) return;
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
    if (stick?.id === event.pointerId) {
      stick = null;
      knob.style.transform = '';
      pad.classList.remove('held');
      Object.assign(pad.style, { left: '', top: '' });
    }
    if (swipe?.id === event.pointerId) swipe = null;
    if (drag?.id === event.pointerId) drag = null;
  });

  return { get on() { return on; }, get third() { return third; }, get place() { return me; }, start, stop, update };
}
