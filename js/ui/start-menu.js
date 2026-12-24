import { wording } from './touch.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (text, onClick, { hint, primary } = {}) => {
  const node = el('button', { type: 'button', className: primary ? 'choice primary' : 'choice' }, el('span', { textContent: text }));
  if (hint) node.append(el('small', { textContent: hint }));
  node.addEventListener('click', onClick);
  return node;
};
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const MODES = {
  levels: ['Levels', 'Start small with rabbits. Reach goals to add land and animals.'],
  free: ['Free Play', 'The whole forest and every animal, with no goals.'],
};
const SOUNDS = [['music', 'Music'], ['weather', 'Nature sounds']];

// The start screen. summary() describes the player's current world, or returns
// null when there is none. Nothing is replaced until the player confirms it.
export function createStartMenu({ root, veil, sound, summary, onContinue, onCreate, onKeepCopy, onShow }) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const title = el('h1', { className: 'wordmark' });
  title.setAttribute('aria-label', 'MICRO WORLD');
  let letter = 0;
  for (const word of ['MICRO', 'WORLD']) {
    const line = el('span', { className: 'word' }, ...[...word].map((text) => {
      const node = el('span', { textContent: text });
      node.style.setProperty('--i', letter++);
      return node;
    }));
    line.setAttribute('aria-hidden', 'true');
    title.append(line);
  }
  const view = el('div', { className: 'menu-view' });
  const listen = el('p', { className: 'listen', textContent: wording('Click anywhere to hear the forest') });
  root.append(el('div', { className: 'menu-column' }, title, view), listen);

  let isOpen = false;
  let busy = false;
  let back = null;
  let problem = '';

  function show(name, content, goBack = null) {
    back = goBack;
    view.replaceChildren(...content);
    view.dataset.view = name;
    // Restarts the entrance animation for each view.
    view.style.animation = 'none';
    void view.offsetWidth;
    view.style.animation = '';
    (view.querySelector('.primary:not(:disabled)') ?? view.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  const heading = (text) => el('h2', { textContent: text });
  const text = (value, className = '') => el('p', { textContent: value, className });

  function home() {
    const current = summary();
    const proceed = button('Continue Game', () => leave(onContinue), { hint: current ?? 'No saved world yet', primary: Boolean(current) });
    proceed.disabled = !current;
    const content = [
      button('Start Game', () => chooseMode(home, (mode) => (summary() ? confirmReplace(() => chooseModeAgain(), () => create(mode)) : create(mode))), { primary: !current }),
      proceed,
      button('New Game', () => (summary() ? confirmReplace(home, () => chooseMode(home, create)) : chooseMode(home, create))),
      button('Settings', settings),
    ];
    if (problem) content.push(text(problem, 'menu-problem'));
    show('home', content);
  }
  const chooseModeAgain = () => chooseMode(home, (mode) => confirmReplace(chooseModeAgain, () => create(mode)));

  function chooseMode(goBack, onPick) {
    show('modes', [
      heading('How do you want to play?'),
      ...Object.entries(MODES).map(([mode, [name, hint]]) => button(name, () => onPick(mode), { hint, primary: mode === 'levels' })),
      button('Back', goBack),
    ], goBack);
  }

  function confirmReplace(goBack, onYes) {
    const status = text('', 'menu-problem');
    status.setAttribute('role', 'status');
    show('confirm', [
      heading('Start a fresh world?'),
      text(`This replaces your current world: ${summary()}.`),
      button('Save a copy, then start', async () => {
        if (busy) return;
        busy = true;
        try {
          await onKeepCopy();
        } catch (error) {
          console.error('Could not keep a copy', error);
          status.textContent = 'The copy did not save, so nothing was replaced. Your browser may be out of space.';
          return;
        } finally {
          busy = false;
        }
        onYes();
      }, { hint: 'Open it later with the disk button', primary: true }),
      button('Start without saving', onYes),
      button('Back', goBack),
      status,
    ], goBack);
  }

  function settings() {
    const rows = SOUNDS.map(([kind, label]) => {
      const mute = el('button', { type: 'button' });
      const range = el('input', { type: 'range', min: 0, max: 100, step: 5 });
      range.setAttribute('aria-label', `${label} volume`);
      const amount = el('output');
      const refresh = () => {
        const off = sound.isMuted(kind);
        const icons = kind === 'music' ? ['music', 'musicOff'] : ['sound', 'muted'];
        setIcon(mute, icons[Number(off)], `${off ? 'Unmute' : 'Mute'} ${label.toLowerCase()}`);
        range.value = sound.volume(kind);
        amount.textContent = off ? 'Off' : `${sound.volume(kind)}%`;
      };
      mute.addEventListener('click', () => { sound.toggle(kind); refresh(); });
      range.addEventListener('input', () => { sound.setVolume(kind, Number(range.value)); refresh(); });
      refresh();
      return el('div', { className: 'volume' }, mute, el('span', { textContent: label }), range, amount);
    });
    show('settings', [heading('Settings'), ...rows, text('The buttons in the top bar mute these too.'), button('Back', home, { primary: true })], home);
  }

  const create = (mode) => leave(() => onCreate(mode));

  // Fades out, swaps the world while nothing can be seen, and fades back in.
  async function change(action) {
    if (busy) return;
    busy = true;
    const fade = calm.matches ? 0 : 450;
    veil.classList.add('on');
    await wait(fade);
    try {
      action();
    } finally {
      // Two frames let the new view be drawn before it is revealed.
      await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      veil.classList.remove('on');
      busy = false;
    }
  }

  function setOpen(on) {
    isOpen = on;
    root.hidden = !on;
    document.body.classList.toggle('menu', on);
  }
  const leave = (action) => change(() => { setOpen(false); action(); });

  window.addEventListener('keydown', (event) => {
    if (!isOpen || busy || event.key !== 'Escape' || !back) return;
    event.stopImmediatePropagation();
    back();
  });

  return {
    get isOpen() { return isOpen; },
    // Called for the first screen, where there is nothing to fade from.
    start(message = '') {
      problem = message;
      setOpen(true);
      onShow();
      home();
    },
    open: () => change(() => { problem = ''; setOpen(true); onShow(); home(); }),
    update() { listen.classList.toggle('gone', sound.isPlaying || (sound.isMuted('music') && sound.isMuted('weather'))); },
  };
}
