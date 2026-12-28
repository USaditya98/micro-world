import { createSound } from './audio/sound.js';
import { AUTOSAVE_MS, MAX_FRAME_MS, SPEEDS, WORLD_SIZE } from './config.js';
import { createRenderer } from './rendering/renderer.js';
import { tick } from './simulation/engine.js';
import { createLog } from './simulation/log.js';
import { createTracks } from './simulation/survey.js';
import { census } from './simulation/organism.js';
import { canPay, nextLandCost } from './simulation/care.js';
import { addLand, availableSpots, beginCare } from './simulation/levels.js';
import { forceWeather, seasonOf, weatherName } from './simulation/weather.js';
import { setSeasonDays } from './simulation/calendar.js';
import { hourMs, USUAL_TIME } from './data/time.js';
import { loadWorld, saveWorld } from './storage/database.js';
import { updateAnimalCard } from './ui/animal-card.js';
import { createBlueprint } from './ui/blueprint.js';
import { createDashboard } from './ui/dashboard.js';
import { createHints } from './ui/hints.js';
import { createGodMode } from './ui/god-mode.js';
import { setIcon } from './ui/icons.js';
import { createCarePanel } from './ui/care-panel.js';
import { createLevelPanel } from './ui/level-panel.js';
import { createSaveMenu, describeWorld, keepCopy, nameFor } from './ui/save-menu.js';
import { createExplorer } from './ui/explorer.js';
import { createTimeSettings } from './ui/time-settings.js';
import { createTutorial } from './ui/tutorial.js';
import { LESSONS } from './data/tutorial.js';
import { createWalk } from './ui/walk.js';
import { WALKER } from './data/walker.js';
import { isInside } from './simulation/nests.js';
import { scaredFrom } from './simulation/walker.js';
import { SPECIES } from './data/species.js';
import { createStartMenu } from './ui/start-menu.js';
import { createSoilCard } from './ui/soil-card.js';
import { timePicture, weatherPicture } from './data/pictures.js';
import { createPopulationPanel } from './ui/population-panel.js';
import { BIOMES } from './data/biomes.js';
import { cellAt } from './world/grid.js';
import { advanceBackdrop, createBackdrop } from './world/backdrop.js';
import { generateEmpty, generateLevels, generateWorld } from './world/generator.js';

const $ = (id) => document.getElementById(id);

const sound = createSound();

// The player's world. It stays null until there is one, even while the start
// screen shows its own forest.
let world = null;
let backdrop = null;
let startMenu;
let timeSettings;
let walk;
let tutorial;
// During the tutorial a practice world takes the place of the player's, which waits here.
let waiting = null;
let edits = 0, bought = 0;
const PRACTICE_SEED = 5;
// The speed to go back to after a walk.
let speedBefore = 1;
let explorer;
let view;
let updatePopulation;
let updateLevel;
let care;
let alarm = null;
let edgesShown = '';
let godMode;
let blueprint;
let dashboard;
let hints;
// What the analysis panels remember about the world while it runs.
const log = createLog();
const tracks = createTracks();
let soilCard;
let unsaved = false;
// Whether a named copy of the world exactly as it is now exists.
let kept = false;
let saveTimer = 0;
let selectedId = null;
let running = false;
let following = false;
let accumulator = 0;
let elapsedRunning = 0;
let lastFrame = 0;
let lastSave = 0;
let saveCount = 0;

// How long one hour takes on the start screen, where animals move calmly.
const BACKDROP_STEP_MS = 1500;

const narrow = window.matchMedia('(max-width: 700px)');

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

async function save() {
  // The practice world of the tutorial is never kept.
  if (waiting) { unsaved = false; return; }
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

const selected = () => [...world.organisms, ...world.fish].find((o) => o.id === selectedId) ?? null;

function select(id) {
  selectedId = id;
  if (id) soilCard.show(world, null);
  if (!id && following) setFollowing(false);
  showCard();
}

// Hidden when nothing is selected, and while God Mode needs the space.
function showCard() {
  const animal = selected();
  const busy = godMode.on || blueprint.on;
  $('animal').hidden = !animal || busy;
  if (animal) updateAnimalCard(animal, world);
  soilCard.update(world, busy);
  if (!busy && !care.picked) view.showBrush(soilCard.place ? [soilCard.place] : []);
}

// Clicking open ground or water shows how it is doing, unless the camera is following an animal.
function selectSoil(place) {
  if (following || !soilCard.show(world, place)) return;
  select(null);
}

// Steps through the living members of a species, one per press.
function selectNext(speciesId) {
  const members = speciesId === 'fish' ? world.fish.filter((o) => o.alive) : world.organisms.filter((o) => o.alive && o.speciesId === speciesId);
  if (!members.length) return;
  const at = members.findIndex((o) => o.id === selectedId);
  select(members[(at + 1) % members.length].id);
}

// Seasons as long as the player wants. Goals of Levels are made for the usual ones.
const applySeasons = () => setSeasonDays(world, world.levels ? USUAL_TIME.season : timeSettings.time.season);
const hourLength = () => Math.max(walk.on ? WALKER.hour : 0, hourMs(world.clock.hour, timeSettings.time));
// An animal that is about to bolt from someone close by does not wait for the hour to end.
// Only every other hour is cut short, so time never races while someone stands in a crowd.
let hurried = false, hurrying = false;
const bolting = () => walk.on && !hurried && world.organisms.some((o) => o.alive && !['flee', 'hide'].includes(o.state) && !isInside(world, o) && Math.max(Math.abs(o.x - world.walker.x), Math.abs(o.y - world.walker.y)) <= scaredFrom(world, o));

// What can be heard from where the walker stands: the nearest water, and the animals around.
function surroundings() {
  const { x, y, yaw, speed, grounded, wet, step } = walk.place;
  let water = 9;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const cell = cellAt(world, Math.floor(x) + dx, Math.floor(y) + dy);
    if (cell?.type === 'water') water = Math.min(water, Math.hypot(dx, dy) * (cell.river === undefined ? 1.8 : 1));
  }
  return { x, y, yaw, water, steps: grounded && speed > 0.3 ? step : null, wet, animals: world.organisms };
}

function showWorld(next) {
  world = next;
  applySeasons();
  beginCare(world);
  accumulator = 0;
  for (const animal of [...world.organisms, ...world.fish]) animal.trail = [{ x: animal.x, y: animal.y }];
  selectedId = null;
  soilCard.show(world, null);
  edgesShown = '';
  view.setWorld(world);
  godMode.setWorld(world);
  // Levels have to be won without it.
  $('edit').hidden = world.levels !== null;
  blueprint.setWorld(world);
  dashboard.setWorld(world);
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
  // The words give way when the bar is full. The temperature always stays.
  const [picture, words, warmth] = $('weather').children;
  const season = seasonOf(day, world).name, sky = weatherName(weather);
  $('time-picture').innerHTML = timePicture(world.clock);
  picture.textContent = weatherPicture(season, weather.type, sky);
  words.textContent = `${season}, ${sky.toLowerCase()},`;
  warmth.textContent = ` ${Math.round(weather.temperature)} °C`;
  $('weather').title = words.textContent + warmth.textContent;
  if (selectedId && !selected()) select(null);
  else showCard();
  updatePopulation(world, census(world));
  updateLevel(world);
  care.update(world);
  // Fast time drops back when trouble is announced or a heart is lost, so there is time to act.
  const { trouble, hearts, news } = world.levels?.care ?? {};
  const next = `${world.seed}:${trouble?.day ?? ''}:${news && ['hurt', 'sick', 'gone', 'lost', 'fire'].includes(news.type) ? news.day : ''}:${hearts}`;
  if (next !== alarm) {
    const same = alarm?.startsWith(`${world.seed}:`);
    alarm = next;
    if (same && (trouble || news) && world.speed > 1) setSpeed(1);
  }
  updateEdges();
}

// The glowing areas appear once a level is complete, and make way for God Mode.
function updateEdges() {
  const poor = world.levels?.care && !canPay(world, nextLandCost(world));
  const spots = walk?.on || godMode.on || blueprint.on || poor ? [] : availableSpots(world);
  const ids = spots.map((spot) => spot.id).join();
  if (edgesShown === ids) return;
  edgesShown = ids;
  view.showEdges(spots);
  if (!spots.length && !godMode.on) view.hoverEdge(null);
}

function growLand(piece) {
  if (!addLand(world, piece)) return;
  kept = false;
  const wasRunning = running;
  const speed = world.speed;
  view.hoverEdge(null);
  showWorld(world);
  setSpeed(speed);
  setRunning(wasRunning);
  save();
}

// Pictures drawn since the forest behind the menu was covered.
let settled = 0;
function drawStart(elapsed) {
  accumulator += elapsed;
  elapsedRunning += elapsed / 1000;
  if (accumulator >= BACKDROP_STEP_MS) {
    accumulator -= BACKDROP_STEP_MS;
    advanceBackdrop(backdrop);
    view.refreshPlants();
  }
  sound.update(backdrop, true);
  startMenu.update();
  view.draw(accumulator / BACKDROP_STEP_MS, elapsedRunning, null);
}

function startLesson(id) {
  waiting ??= { world, kept };
  $('saves-button').disabled = true;
  view.setMenu(false);
  const { world: kind } = LESSONS.find((lesson) => lesson.id === id);
  showWorld(kind === 'levels' ? generateLevels(PRACTICE_SEED) : generateWorld(PRACTICE_SEED, 'Practice Forest'));
  clearView();
  setRunning(true);
  tutorial.begin(id);
}

// Gives the player their own world back, just as it was.
function endPractice() {
  if (!waiting) return;
  tutorial.stop();
  clearTimeout(saveTimer);
  unsaved = false;
  ({ world, kept } = waiting);
  waiting = null;
  $('saves-button').disabled = false;
}

// What the tutorial looks at to see whether a step is done.
function lessonState() {
  const { x, y, yaw, far } = view.centre, { place } = walk;
  const pressed = (list) => document.querySelector(`${list} [aria-pressed="true"]`)?.textContent;
  return {
    x, y, yaw, far, running, following, edits, bought,
    speed: world.speed,
    selected: Boolean(selectedId),
    ground: Boolean(soilCard.place),
    list: !$('population').hidden,
    graph: !$('population').hidden && !$('population').classList.contains('listing'),
    dashboard: dashboard.on,
    lines: [...document.querySelectorAll('#dashboard details, #dashboard .dash-row')].map((line) => Number(line.open ?? line.getAttribute('aria-expanded') === 'true')).join(''),
    blueprint: blueprint.on,
    layer: pressed('#blueprint .layers'),
    god: godMode.on,
    tab: pressed('#god-mode .tabs'),
    wet: Boolean(world.weather.forced) && ['rain', 'storm'].includes(world.weather.type),
    goal: !$('goal').hidden,
    shop: pressed('#goal .care-tabs'),
    picked: Boolean(care.picked),
    walking: walk.on,
    third: walk.third,
    gaze: place.yaw,
    atX: place.x,
    atY: place.y,
    pace: world.walker?.pace ?? 0,
    jumping: walk.on && !place.grounded,
    music: sound.isMuted('music'),
    nature: sound.isMuted('weather'),
  };
}

// Closes whatever is open over the land.
function clearView() {
  walk.stop();
  godMode.toggle(false);
  blueprint.toggle(false);
  dashboard.toggle(false);
  care.drop();
  select(null);
  soilCard.show(world, null);
  updatePopulation.close();
  showCard();
}

// The player's world waits, saved, while the start screen is open.
function showBackdrop() {
  walk.stop();
  // On the first screen the player's world has not been opened yet.
  if (world && backdrop) {
    if (running || unsaved) save();
    setRunning(false);
    godMode.toggle(false);
    blueprint.toggle(false);
    dashboard.toggle(false);
    care.drop();
    updatePopulation.close();
    select(null);
    setFollowing(false);
  }
  endPractice();
  accumulator = 0;
  backdrop = createBackdrop();
  view.setWorld(backdrop);
  view.setMenu(true);
}

function enterWorld(next) {
  view.setMenu(false);
  const known = next === world;
  showWorld(next);
  if (!known) {
    kept = false;
    save();
  }
  setRunning(true);
}

function frame(now) {
  requestAnimationFrame(frame);
  // Clamping means time spent in a hidden tab is never simulated.
  const elapsed = Math.min(now - lastFrame, MAX_FRAME_MS);
  lastFrame = now;
  // It covers everything, so nothing behind it moves or needs drawing.
  if (explorer.isOpen) return undefined;
  if (startMenu.isOpen) {
    $('hint').hidden = true;
    // Under the first screen the forest is drawn a few times, to have it ready, and then rests.
    if (startMenu.isCovered && (settled += 1) > 24) return sound.update(backdrop, true);
    if (!startMenu.isCovered) settled = 0;
    return drawStart(elapsed);
  }
  if (running) {
    const rush = bolting();
    hurrying ||= rush;
    accumulator += elapsed * world.speed * (rush ? 4 : 1);
    // Slow motion slows everything that moves. Faster speeds only make the hours shorter.
    elapsedRunning += (elapsed / 1000) * Math.min(1, world.speed);
    let ticked = false;
    for (let hour = hourLength(); accumulator >= hour; hour = hourLength()) {
      tick(world, log.report);
      hurried = hurrying;
      hurrying = false;
      log.follow(world);
      blueprint.follow();
      dashboard.changed();
      kept = false;
      accumulator -= hour;
      ticked = true;
    }
    if (ticked) {
      view.refreshPlants();
      updatePanels();
    }
    if (now - lastSave > AUTOSAVE_MS) save();
  }
  if (walk.on) walk.update(now, $('clock').textContent, $('weather').title);
  sound.update(world, running, walk.on ? surroundings() : null);
  godMode.update(now);
  blueprint.update(now);
  dashboard.update(now);
  tutorial.update(now);
  hints.update(now, { running, busy: tutorial.on || godMode.on || blueprint.on || dashboard.on || walk.on || Boolean(document.querySelector('dialog[open]')) || (narrow.matches && ['population', 'animal', 'soil'].some((id) => !$(id).hidden)) });
  view.draw(Math.min(1, accumulator / hourLength()), elapsedRunning, godMode.on || blueprint.on ? null : selectedId);
  return undefined;
}

// A click selects the nearest animal; a drag only moves the camera.
function bindPicking(canvas) {
  let down = null;
  canvas.addEventListener('pointerdown', (event) => { down = event.button === 0 && event.isPrimary ? [event.clientX, event.clientY] : null; });
  canvas.addEventListener('pointerup', (event) => {
    if (!down || godMode.on || walk.on || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > (event.pointerType === 'touch' ? 12 : 5)) return;
    if (care.picked) return care.use(view.pickCell(event.clientX, event.clientY));
    if (blueprint.on) return blueprint.inspect(view.pickCell(event.clientX, event.clientY));
    const piece = view.pickEdge(event.clientX, event.clientY);
    if (piece !== null) return growLand(piece);
    const id = view.pick(event.clientX, event.clientY);
    if (id) select(id);
    else selectSoil(view.pickCell(event.clientX, event.clientY, true));
    return undefined;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (walk.on) return;
    if (care.picked) { if (!event.buttons && event.pointerType !== 'touch') care.hover(view.pickCell(event.clientX, event.clientY)); }
    else if (edgesShown && !event.buttons) view.hoverEdge(view.pickEdge(event.clientX, event.clientY));
  });
}

// On upright phones, cards open over the bottom of the map.
function watchCards() {
  const cards = ['population', 'dashboard', 'animal', 'soil', 'blueprint', 'god-mode'].map($);
  const measure = () => view.setCovered(narrow.matches ? Math.max(...cards.map((card) => card.offsetHeight)) : 0);
  const observer = new ResizeObserver(measure);
  for (const card of cards) observer.observe(card);
  narrow.addEventListener('change', measure);
}

function bindControls() {
  updatePopulation = createPopulationPanel({ bar: $('counts'), panel: $('population'), onSelectSpecies: selectNext, onExplore: (id) => explorer.open(id) });
  soilCard = createSoilCard({ panel: $('soil'), onClose: () => { soilCard.show(world, null); showCard(); } });
  updateLevel = createLevelPanel({ button: $('level'), panel: $('goal'), onGrow: growLand, onPoint: (id) => view.hoverEdge(id) });
  care = createCarePanel({
    panel: $('goal'),
    bar: $('care-bar'),
    view,
    onChange(ground) {
      bought += 1;
      unsaved = true;
      kept = false;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 600);
      if (ground) view.groundEdited();
      dashboard.changed();
      updatePanels();
    },
    onPick(id) {
      if (!id) return;
      blueprint.toggle(false);
      select(null);
      soilCard.show(world, null);
      view.hoverEdge(null);
      // The card makes way for the land on phones.
      if (narrow.matches) updateLevel.close();
    },
  });
  let resume = false;
  const saveMenu = createSaveMenu({
    dialog: $('saves'),
    getWorld: () => world,
    isKept: () => kept,
    onKept: () => { kept = true; },
    onOpenWorld(opened) {
      resume = false;
      showWorld(opened);
      kept = true;
      save();
    },
    onClose() { if (resume) setRunning(true); },
  });
  // The world waits while the menu is open.
  const openSaves = () => {
    if (startMenu.isOpen || waiting || document.querySelector('dialog[open]')) return;
    walk.stop();
    resume = running;
    if (running) togglePlay();
    saveMenu.open();
  };
  setIcon($('saves-button'), 'save', 'Save or open a world (Ctrl+S)');
  $('saves-button').addEventListener('click', openSaves);
  window.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
    event.preventDefault();
    openSaves();
  });
  setIcon($('home'), 'home', 'Start screen: new game and settings');
  $('home').addEventListener('click', () => startMenu.open());
  const showSound = () => {
    setIcon($('sound'), sound.isMuted('weather') ? 'muted' : 'sound', sound.isMuted('weather') ? 'Turn nature sounds on' : 'Mute nature sounds');
    setIcon($('music'), sound.isMuted('music') ? 'musicOff' : 'music', sound.isMuted('music') ? 'Turn music on' : 'Mute music');
  };
  hints = createHints({
    root: $('hint'),
    state: () => ({ world, selected: Boolean(selectedId), following, ground: Boolean(soilCard.place), dashboard: dashboard.on, blueprint: blueprint.on, god: godMode.on, population: !$('population').hidden }),
  });
  explorer = createExplorer({ dialog: $('explorer') });
  timeSettings = createTimeSettings();
  tutorial = createTutorial({
    root: $('lesson'),
    ring: $('ring'),
    state: lessonState,
    onLesson: startLesson,
    onLeave: () => startMenu.open('tutorial'),
    onRest: clearView,
  });
  startMenu = createStartMenu({
    tutorial,
    onLesson(id) { showSound(); startLesson(id); },
    timeSettings,
    onExplore: () => explorer.open(),
    hints,
    root: $('start'),
    veil: $('veil'),
    sound,
    summary: () => (world ? describeWorld(world) : null),
    mine: () => (world?.biome ? { biome: world.biome, day: world.clock.day } : null),
    onShow: showBackdrop,
    onContinue() { showSound(); enterWorld(world); },
    onCreate(mode, biome) {
      showSound();
      if (mode === 'biomes') enterWorld(generateWorld(newSeed(), BIOMES[biome].name, WORLD_SIZE, biome));
      else enterWorld((mode === 'levels' ? generateLevels : generateEmpty)(newSeed()));
      // An empty land is there to be filled.
      if (mode === 'free') godMode.toggle(true);
    },
    onKeepCopy: () => keepCopy(world, nameFor(world)),
  });
  showSound();
  $('sound').addEventListener('click', () => { sound.toggle('weather'); showSound(); });
  $('music').addEventListener('click', () => { sound.toggle('music'); showSound(); });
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
      edits += 1;
      if (ground) view.groundEdited();
      dashboard.changed();
      updatePanels();
    },
    onWeather(type, strength) {
      forceWeather(world, type, strength);
      dashboard.changed();
      updatePanels();
    },
    // Several quick edits share one save.
    onStroke() {
      unsaved = true;
      kept = false;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 600);
    },
    onToggle(on) {
      setIcon($('edit'), 'edit', on ? 'Finish editing (Esc)' : 'Edit world');
      $('edit').setAttribute('aria-pressed', String(on));
      if (on) blueprint.toggle(false);
      if (on && following) setFollowing(false);
      showCard();
      updateEdges();
    },
  });
  $('edit').addEventListener('click', () => godMode.toggle());
  setIcon($('blueprint-button'), 'layers', 'Blueprint Mode: heatmaps (B)');
  blueprint = createBlueprint({
    panel: $('blueprint'),
    view,
    tracks,
    onToggle(on) {
      setIcon($('blueprint-button'), 'layers', on ? 'Back to normal view (Esc)' : 'Blueprint Mode: heatmaps (B)');
      $('blueprint-button').setAttribute('aria-pressed', String(on));
      if (on) { godMode.toggle(false); care.drop(); }
      if (on && following) setFollowing(false);
      showCard();
      updateEdges();
    },
  });
  $('blueprint-button').addEventListener('click', () => blueprint.toggle());
  setIcon($('walk-button'), 'walk', 'Walk in the forest (V)');
  walk = createWalk({
    root: $('walk'),
    canvas: $('world'),
    view,
    nameOf: (id) => { const animal = world.organisms.find((o) => o.id === id && o.alive); return animal && SPECIES[animal.speciesId].name.toLowerCase(); },
    onObserve: select,
    onToggle(on) {
      if (on) {
        speedBefore = world.speed;
        if (world.speed > 1) setSpeed(1);
        setRunning(true);
      } else setSpeed(speedBefore);
      accumulator = 0;
      updatePanels();
    },
  });
  const goWalking = () => {
    godMode.toggle(false);
    blueprint.toggle(false);
    dashboard.toggle(false);
    care.drop();
    select(null);
    if (following) setFollowing(false);
    walk.start(world, view.centre);
  };
  $('walk-button').addEventListener('click', goWalking);
  window.addEventListener('keydown', (event) => {
    if (startMenu.isOpen || walk.on || event.code !== 'KeyV' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || event.target.closest?.('input, select')) return;
    goWalking();
  });
  setIcon($('dashboard-button'), 'chart', 'Ecosystem dashboard (D)');
  dashboard = createDashboard({
    panel: $('dashboard'),
    log,
    tracks,
    onShowLayer: (id, species) => blueprint.showLayer(id, species),
    onToggle(on) { $('dashboard-button').setAttribute('aria-pressed', String(on)); },
  });
  $('dashboard-button').addEventListener('click', () => dashboard.toggle());
  window.addEventListener('keydown', (event) => {
    if (startMenu.isOpen || walk.on || !['b', 'd'].includes(event.key.toLowerCase()) || event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || event.target.closest?.('input, select')) return;
    (event.key.toLowerCase() === 'b' ? blueprint : dashboard).toggle();
  });
  window.addEventListener('keydown', (event) => {
    if (startMenu.isOpen || walk.on || event.code !== 'Space' || event.repeat || document.querySelector('dialog[open]') || event.target.closest?.('button, summary')) return;
    event.preventDefault();
    togglePlay();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (running || unsaved)) save(); });
  window.addEventListener('pagehide', () => { if (running || unsaved) save(); });
}

async function start() {
  try {
    view = createRenderer($('world'), { onLightning: sound.thunder });
    watchCards();
  } catch (error) {
    console.error(error);
    $('message').textContent = 'This browser could not start 3D graphics. Turn on hardware acceleration or try another browser.';
    $('message').hidden = false;
    return;
  }
  let problem = '';
  try {
    world = await loadWorld();
  } catch (error) {
    console.error('Load failed', error);
    problem = 'Your saved world could not be read. Reload the page to try again.';
  }
  bindControls();
  if (world) $('save').textContent = 'Saved';
  startMenu.start(problem);
  document.body.classList.add('ready');
  lastFrame = performance.now();
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch((error) => console.error('Offline mode unavailable', error));
  }
}

start();
