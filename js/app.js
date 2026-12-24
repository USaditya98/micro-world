import { AUTOSAVE_MS, MAX_FRAME_MS, SPEEDS, STEP_MS } from './config.js';
import { createRenderer } from './rendering/renderer.js';
import { tick } from './simulation/engine.js';
import { countPopulation } from './simulation/organism.js';
import { forceWeather, seasonOf, weatherName } from './simulation/weather.js';
import { loadWorld, saveWorld } from './storage/database.js';
import { updateAnimalCard } from './ui/animal-card.js';
import { createGodMode } from './ui/god-mode.js';
import { setIcon } from './ui/icons.js';
import { createPopulationPanel } from './ui/population-panel.js';
import { generateWorld } from './world/generator.js';

const $ = (id) => document.getElementById(id);

let world;
let view;
let updatePopulation;
let godMode;
let unsaved = false;
let saveTimer = 0;
let selectedId = null;
let running = false;
let following = false;
let accumulator = 0;
let elapsedRunning = 0;
let lastFrame = 0;
let lastSave = 0;
let saveCount = 0;

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

async function save() {
  const id = ++saveCount;
  clearTimeout(saveTimer);
  unsaved = false;
  lastSave = performance.now();
  $('save').textContent = 'Saving…';
  let message = 'Saved';
  try {
    await saveWorld(world);
  } catch (error) {
    console.error('Save failed', error);
    message = 'Not saved';
    unsaved = true;
  }
  if (id !== saveCount) return;
  $('save').textContent = message;
  $('save').classList.toggle('problem', unsaved);
}

function setRunning(on) {
  running = on;
  setIcon($('play'), on ? 'pause' : 'play', on ? 'Pause (Space)' : 'Play (Space)');
}

function togglePlay() {
  setRunning(!running);
  if (!running) save();
}

function setSpeed(speed) {
  world.speed = speed;
  for (const button of $('speeds').children) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.speed) === speed));
  }
}

function setFollowing(on) {
  following = on;
  $('follow').setAttribute('aria-pressed', String(on));
  setIcon($('follow'), 'follow', on ? 'Stop following' : 'Follow this animal');
  view.setFollowing(on);
}

const selected = () => world.organisms.find((o) => o.id === selectedId) ?? null;

function select(id) {
  selectedId = id;
  if (!id && following) setFollowing(false);
  showCard();
}

// Hidden when nothing is selected, and while God Mode needs the space.
function showCard() {
  const animal = selected();
  $('animal').hidden = !animal || godMode.on;
  if (animal) updateAnimalCard(animal);
}

// Steps through the living members of a species, one per press.
function selectNext(speciesId) {
  const members = world.organisms.filter((o) => o.alive && o.speciesId === speciesId);
  if (!members.length) return;
  const at = members.findIndex((o) => o.id === selectedId);
  select(members[(at + 1) % members.length].id);
}

function showWorld(next) {
  world = next;
  accumulator = 0;
  for (const animal of world.organisms) animal.trail = [{ x: animal.x, y: animal.y }];
  selectedId = null;
  view.setWorld(world);
  godMode.setWorld(world);
  setSpeed(SPEEDS.includes(world.speed) ? world.speed : 1);
  setFollowing(false);
  view.resetView();
  setRunning(false);
  updatePanels();
}

function updatePanels() {
  const { day, hour } = world.clock;
  $('name').textContent = world.name;
  $('clock').textContent = `Day ${day}, ${String(hour).padStart(2, '0')}:00`;
  const { weather } = world;
  $('weather').textContent = `${seasonOf(day).name}, ${weatherName(weather).toLowerCase()}, ${Math.round(weather.temperature)} °C`;
  if (selectedId && !selected()) select(null);
  else showCard();
  updatePopulation(world, countPopulation(world));
}

function frame(now) {
  requestAnimationFrame(frame);
  // Clamping means time spent in a hidden tab is never simulated.
  const elapsed = Math.min(now - lastFrame, MAX_FRAME_MS);
  lastFrame = now;
  if (running) {
    accumulator += elapsed * world.speed;
    elapsedRunning += elapsed / 1000;
    let ticked = false;
    while (accumulator >= STEP_MS) {
      tick(world);
      accumulator -= STEP_MS;
      ticked = true;
    }
    if (ticked) {
      view.refreshPlants();
      updatePanels();
    }
    if (now - lastSave > AUTOSAVE_MS) save();
  }
  godMode.update(now);
  view.draw(accumulator / STEP_MS, elapsedRunning, godMode.on ? null : selectedId);
}

// A click selects the nearest animal; a drag only moves the camera.
function bindPicking(canvas) {
  let down = null;
  canvas.addEventListener('pointerdown', (event) => { down = event.button === 0 ? [event.clientX, event.clientY] : null; });
  canvas.addEventListener('pointerup', (event) => {
    if (!down || godMode.on || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
    const id = view.pick(event.clientX, event.clientY);
    if (id) select(id);
  });
}

function bindControls() {
  updatePopulation = createPopulationPanel({ bar: $('counts'), panel: $('population'), onSelectSpecies: selectNext });
  setIcon($('new'), 'plus', 'New world');
  setIcon($('deselect'), 'close', 'Close');
  for (const speed of SPEEDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.speed = speed;
    button.textContent = `${speed}×`;
    button.setAttribute('aria-label', `Speed ${speed} times`);
    button.addEventListener('click', () => setSpeed(speed));
    $('speeds').append(button);
  }
  $('play').addEventListener('click', togglePlay);
  $('follow').addEventListener('click', () => {
    setFollowing(!following);
    if (!following) view.resetView();
  });
  $('deselect').addEventListener('click', () => {
    if (following) view.resetView();
    select(null);
  });
  bindPicking($('world'));
  godMode = createGodMode({
    panel: $('god-mode'),
    canvas: $('world'),
    view,
    onEdited({ ground }) {
      if (ground) view.groundEdited();
      updatePanels();
    },
    onWeather(type) {
      forceWeather(world, type);
      updatePanels();
    },
    // Several quick edits share one save.
    onStroke() {
      unsaved = true;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 600);
    },
    onToggle(on) {
      setIcon($('edit'), 'edit', on ? 'Finish editing (Esc)' : 'Edit world');
      $('edit').setAttribute('aria-pressed', String(on));
      if (on && following) setFollowing(false);
      showCard();
    },
  });
  $('edit').addEventListener('click', () => godMode.toggle());
  $('new').addEventListener('click', () => $('confirm').showModal());
  $('confirm').addEventListener('close', () => {
    if ($('confirm').returnValue !== 'create') return;
    showWorld(generateWorld(newSeed()));
    save();
  });
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.repeat || $('confirm').open || event.target.closest?.('button, summary')) return;
    event.preventDefault();
    togglePlay();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (running || unsaved)) save(); });
  window.addEventListener('pagehide', () => { if (running || unsaved) save(); });
}

async function start() {
  try {
    view = createRenderer($('world'));
  } catch (error) {
    console.error(error);
    $('message').textContent = 'This browser could not start 3D graphics. Turn on hardware acceleration or try another browser.';
    $('message').hidden = false;
    return;
  }
  let saved = null;
  try {
    saved = await loadWorld();
  } catch (error) {
    console.error('Load failed', error);
  }
  bindControls();
  showWorld(saved ?? generateWorld(newSeed()));
  if (saved) $('save').textContent = 'Saved';
  else save();
  document.body.classList.add('ready');
  lastFrame = performance.now();
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch((error) => console.error('Offline mode unavailable', error));
  }
}

start();
