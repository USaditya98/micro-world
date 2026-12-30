import { RELEASE } from '../config.js';
import { calm } from '../core/calm.js';
import { graphicsPage } from './graphics-settings.js';
import { BIOMES } from '../data/biomes.js';
import { createBiomeMap, drawIslands } from './biome-map.js';
import { wording } from './touch.js';
import { drawIcon, setIcon } from './icons.js';
import { openSplash } from './splash.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (text, onClick, { hint, primary, icon } = {}) => {
  const node = el('button', { type: 'button', className: primary ? 'choice primary' : 'choice' }, el('span', { textContent: text }));
  if (hint) node.append(el('small', { textContent: hint }));
  if (icon) node.prepend(drawIcon(icon));
  node.addEventListener('click', onClick);
  return node;
};
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const MODES = {
  levels: ['Levels', 'Start with rabbits. Keep nature in balance, get ready for storms and drought, and buy animals, trees and land.'],
  free: ['Free Play', 'Empty land with no trees or animals. Build your own forest, with no goals.'],
  village: ['Village', 'Build cottages, a well and a market by a forest and a lake. Villagers cut wood, hunt, fish and farm, and the forest has to last.'],
  biomes: ['Real World Biomes', 'Eight real places, each with its own land, wildlife, plants and weather.'],
};
const SOUNDS = [['music', 'Music'], ['weather', 'Nature sounds']];

// The start screen. summary() describes the player's current world, or returns
// null when there is none. Nothing is replaced until the player confirms it.
export function createStartMenu({ root, hints, timeSettings, veil, sound, summary, onContinue, onCreate, onKeepCopy, onShow, mine, onExplore, onAchievements, medals, tutorial, onLesson }) {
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
  const quiet = el('button', { type: 'button' }), wide = el('button', { type: 'button' });
  const corner = el('div', { className: 'menu-corner' }, el('span', { textContent: `Version ${RELEASE}` }), quiet, wide);
  const showCorner = () => {
    const off = sound.isMuted('music') && sound.isMuted('weather');
    setIcon(quiet, off ? 'muted' : 'sound', off ? 'Turn sound on' : 'Turn sound off');
    setIcon(wide, 'wide', document.fullscreenElement ? 'Leave full screen' : 'Full screen');
    wide.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
  };
  quiet.addEventListener('click', () => { sound.toggleAll(); showCorner(); if (view.dataset.view === 'settings') settings(); });
  wide.hidden = !document.fullscreenEnabled;
  wide.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
  document.addEventListener('fullscreenchange', showCorner);
  root.append(el('div', { className: 'menu-column' }, title, view), corner, listen);

  let isOpen = false;
  let busy = false;
  let back = null;
  let problem = '';
  // The last biome picked on the map.
  let picked = null;

  function show(name, content, goBack = null) {
    back = goBack;
    view.replaceChildren(...content);
    view.dataset.view = name;
    root.dataset.view = name;
    showCorner();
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
    const proceed = button('Continue Game', () => leave(onContinue), { hint: current ?? 'No saved world yet', primary: Boolean(current), icon: 'resume' });
    proceed.disabled = !current;
    const content = [
      button('Start Game', () => chooseMode(home, (mode, biome) => (summary() ? confirmReplace(() => pickAgain(mode), () => create(mode, biome)) : create(mode, biome))), { primary: !current, icon: 'play' }),
      proceed,
      button('New Game', () => (summary() ? confirmReplace(home, () => chooseMode(home, create)) : chooseMode(home, create)), { icon: 'sprig' }),
      button('Tutorial', lessons, { hint: learnt(), icon: 'book' }),
      button('Explore Animals', onExplore, { hint: 'Every species up close in 3D, with facts', icon: 'paw' }),
      button('Achievements', onAchievements, { hint: medals(), icon: 'medal' }),
      button('Settings', settings, { icon: 'gear' }),
    ];
    if (problem) content.push(text(problem, 'menu-problem'));
    show('home', content);
  }
  const learnt = () => {
    const list = tutorial.lessons(), count = list.filter((lesson) => lesson.done).length;
    return count === list.length ? 'All lessons finished' : count ? `${count} of ${list.length} lessons finished` : `Learn by playing, in ${list.length} short lessons`;
  };

  // Lessons use a practice world, so the player's own is never in danger.
  function lessons() {
    const list = tutorial.lessons(), next = list.find((lesson) => !lesson.done);
    show('tutorial', [
      heading('Tutorial'),
      text('You practise in a separate forest. Your own world is not changed.'),
      ...list.map(({ id, name, about, done }, i) => {
        const node = button(`${i + 1}. ${name}`, () => leave(() => onLesson(id)), { hint: about, primary: id === next?.id });
        if (done) {
          node.classList.add('finished');
          node.setAttribute('aria-label', `${name}, finished. ${about}`);
        }
        return node;
      }),
      button('Back', home, { icon: 'back' }),
    ], home);
  }

  // Back from the question whether to replace the world, to where it was asked.
  const askThenCreate = (mode, biome) => confirmReplace(() => pickAgain(mode), () => create(mode, biome));
  const chooseModeAgain = () => chooseMode(home, askThenCreate);
  const pickAgain = (mode) => (mode === 'biomes' ? chooseBiome(chooseModeAgain, askThenCreate) : chooseModeAgain());

  function chooseMode(goBack, onPick) {
    picked ??= mine()?.biome ?? 'savanna';
    drawIslands(picked);
    show('modes', [
      heading('How do you want to play?'),
      ...Object.entries(MODES).map(([mode, [name, hint]]) => {
        if (mode !== 'biomes') return button(name, () => onPick(mode), { hint, primary: mode === 'levels', icon: mode });
        const node = button(name, () => chooseBiome(() => chooseMode(goBack, onPick), onPick), { hint, icon: 'globe' });
        node.classList.add('worlds');
        const colours = el('span', { className: 'swatches' }, ...Object.values(BIOMES).map(({ look }) => { const dot = el('i'); dot.style.background = look.accent; return dot; }));
        colours.setAttribute('aria-hidden', 'true');
        node.append(colours);
        return node;
      }),
      button('Back', goBack, { icon: 'back' }),
    ], goBack);
  }

  function chooseBiome(goBack, onPick) {
    picked ??= mine()?.biome ?? 'savanna';
    drawIslands(picked);
    const map = createBiomeMap({
      picked,
      mine: mine(),
      onPick(id) { picked = id; },
      onEnter: (id) => onPick('biomes', id),
      onContinue: () => leave(onContinue),
      onClose: goBack,
    });
    show('biomes', [map.node], goBack);
    map.focus().focus({ preventScroll: true });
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
      }, { hint: 'Open it later with the disk button', primary: true, icon: 'save' }),
      button('Start without saving', onYes),
      button('Back', goBack, { icon: 'back' }),
      status,
    ], goBack);
  }

  function times() {
    show('settings', [heading('Time'), ...timeSettings.page(), button('Back', settings, { primary: true, icon: 'back' })], settings);
  }

  function pictures() {
    show('settings', [heading('Graphics'), ...graphicsPage(), button('Back', settings, { primary: true, icon: 'back' })], settings);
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
    const tips = button('', () => { hints.toggle(); name(); });
    const name = () => {
      tips.setAttribute('aria-pressed', String(hints.isOn));
      tips.replaceChildren(drawIcon('bulb'), el('span', { textContent: `Helpful tips: ${hints.isOn ? 'on' : 'off'}` }), el('small', { textContent: hints.isOn ? 'Short tips while you play, each shown once' : 'Turn on to see all the tips again' }));
    };
    name();
    const still = button('', () => { calm.toggle(); motion(); });
    const motion = () => {
      still.setAttribute('aria-pressed', String(calm.matches));
      still.replaceChildren(drawIcon('access'), el('span', { textContent: `Less movement: ${calm.matches ? 'on' : 'off'}` }), el('small', { textContent: 'Keeps the camera, weather and menus calmer' }));
    };
    motion();
    show('settings', [heading('Settings'), ...rows, button('Graphics', pictures, { hint: 'Quality, shadows, reflections and speed', icon: 'eye' }), button('Time', times, { hint: 'How long days, seasons and years last', icon: 'clock' }), tips, still, text('The buttons in the top bar mute these too.'), button('Back', home, { primary: true, icon: 'back' })], home);
  }

  const create = (mode, biome) => leave(() => onCreate(mode, biome));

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
    if (!isOpen || busy || event.key !== 'Escape' || !back || document.querySelector('dialog[open]')) return;
    event.stopImmediatePropagation();
    back();
  });

  return {
    get isOpen() { return isOpen; },
    // Nothing behind the first screen or the map can be seen.
    get isCovered() { return ['splash', 'biomes'].includes(root.dataset.view); },
    // Called for the first screen, where there is nothing to fade from.
    start(message = '') {
      problem = message;
      setOpen(true);
      onShow();
      root.dataset.view = 'splash';
      openSplash({ root, sound, onLeave: (page) => (page === 'settings' ? settings() : home()) });
    },
    open: (page) => change(() => { problem = ''; setOpen(true); onShow(); if (page === 'tutorial') lessons(); else home(); }),
    update() { listen.classList.toggle('gone', sound.isPlaying || (sound.isMuted('music') && sound.isMuted('weather'))); },
  };
}
