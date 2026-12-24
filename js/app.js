import { AUTOSAVE_MS, MAX_FRAME_MS, SPEEDS, STEP_MS } from './config.js';
import { createRenderer } from './rendering/renderer.js';
import { tick } from './simulation/engine.js';
import { countPopulation } from './simulation/organism.js';
import { loadWorld, saveWorld } from './storage/database.js';
import { updateAnimalCard } from './ui/animal-card.js';
import { createPopulationPanel } from './ui/population-panel.js';
import { generateWorld } from './world/generator.js';

const $ = (id) => document.getElementById(id);

let world;
let view;
let updatePopulation;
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
  lastSave = performance.now();
  $('save').textContent = 'Saving…';
  let message = 'Saved';
  try {
    await saveWorld(world);
  } catch (error) {
    console.error('Save failed', error);
    message = 'Not saved';
  }
  if (id === saveCount) $('save').textContent = message;
}

function setRunning(on) {
  running = on;
  $('play').textContent = on ? 'Pause' : 'Play';
  $('status').textContent = on ? 'Running' : 'Paused';
  document.body.classList.toggle('running', on);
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
  $('follow').textContent = on ? 'Show whole world' : 'Follow this animal';
  view.setFollowing(on);
}

const selected = () => world.organisms.find((o) => o.id === selectedId) ?? null;

function select(id) {
  selectedId = id;
  if (!id && following) setFollowing(false);
  updateAnimalCard(selected());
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
  selectedId = world.organisms.find((o) => o.alive)?.id ?? null;
  view.setWorld(world);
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
  if (selectedId && !selected()) select(null);
  else updateAnimalCard(selected());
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
  view.draw(accumulator / STEP_MS, elapsedRunning, selectedId);
}

// A click selects the nearest animal; a drag only moves the camera.
function bindPicking(canvas) {
  let down = null;
  canvas.addEventListener('pointerdown', (event) => { down = event.button === 0 ? [event.clientX, event.clientY] : null; });
  canvas.addEventListener('pointerup', (event) => {
    if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
    const id = view.pick(event.clientX, event.clientY);
    if (id) select(id);
  });
}

function bindControls() {
  updatePopulation = createPopulationPanel($('population'), { onSelectSpecies: selectNext });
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
  bindPicking($('world'));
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
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) save(); });
  window.addEventListener('pagehide', () => { if (running) save(); });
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
