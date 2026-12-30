import { createSound } from './audio/sound.js';
import { FRAMES, graphics } from './core/graphics.js';
import { AUTOSAVE_MS, MAX_FRAME_MS, SPEEDS, WORLD_SIZE } from './config.js';
import { createRenderer } from './rendering/renderer.js';
import { createClockwork } from './core/clockwork.js';
import { hourOf } from './simulation/engine.js';
import { createLog } from './simulation/log.js';
import { createTracks, healthName, surveyWorld } from './simulation/survey.js';
import { census } from './simulation/organism.js';
import { canPay, costOf, nextLandCost, openLevel } from './simulation/care.js';
import { addLand, availableSpots, beginCare } from './simulation/levels.js';
import { forceWeather, isWet, seasonOf, weatherName, windSpeed } from './simulation/weather.js';
import { setSeasonDays } from './simulation/calendar.js';
import { hourMs, USUAL_TIME } from './data/time.js';
import { loadAchievements, loadJournal, loadWorld, saveAchievements, saveJournal, saveSlowly, saveWorld } from './storage/database.js';
import { updateAnimalCard } from './ui/animal-card.js';
import { createBlueprint } from './ui/blueprint.js';
import { createDashboard } from './ui/dashboard.js';
import { createDock, createPopover, createRail, RAIL } from './ui/hud.js';
import { createVillageMode } from './ui/village-mode.js';
import { createPhoto } from './ui/photo.js';
import { createQuestCard } from './ui/quest-card.js';
import { createHints } from './ui/hints.js';
import { createGodMode } from './ui/god-mode.js';
import { drawIcon, setIcon } from './ui/icons.js';
import { createCarePanel } from './ui/care-panel.js';
import { createLevelPanel } from './ui/level-panel.js';
import { createSaveMenu, describeWorld, keepCopy, nameFor } from './ui/save-menu.js';
import { createExplorer } from './ui/explorer.js';
import { createJournal, nameOf } from './core/journal.js';
import { createJournalBook } from './ui/journal.js';
import { ALL, createAchievements, shiningIn } from './core/achievements.js';
import { beginStory, closeStory, isNews, watchStory, wordsOf, writeStory } from './core/story.js';
import { TIER_NAMES } from './data/achievements.js';
import { createAchievementsBook } from './ui/achievements.js';
import { createLifeForm } from './ui/life-form.js';
import { createToast, drawMedal } from './ui/toast.js';
import { createTimeSettings } from './ui/time-settings.js';
import { createTutorial } from './ui/tutorial.js';
import { LESSONS } from './data/tutorial.js';
import { createWalk } from './ui/walk.js';
import { WALKER } from './data/walker.js';
import { isInside } from './simulation/nests.js';
import { reactionTo } from './simulation/walker.js';
import { SPECIES } from './data/species.js';
import { TREES } from './data/trees.js';
import { createStartMenu } from './ui/start-menu.js';
import { createSoilCard } from './ui/soil-card.js';
import { timePicture, weatherPicture } from './data/pictures.js';
import { createPopulationPanel } from './ui/population-panel.js';
import { BIOMES, biomeOf } from './data/biomes.js';
import { cellAt } from './world/grid.js';
import { advanceBackdrop, createBackdrop } from './world/backdrop.js';
import { generateEmpty, generateLevels, generateVillage, generateWorld } from './world/generator.js';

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
let explorer, book, deeds, lifeForm, toast;
const journal = createJournal(null, (pages) => saveJournal(pages).catch((error) => console.error('The journal could not be saved', error)));
// Medals and life stories, for all worlds together. Nothing is counted or saved until what was
// there before has been read.
const achievements = createAchievements(() => keepAchievements());
let counting = false, countedAt = 0;
const COUNT_EVERY_MS = 2000;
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
let rail, dock, photo, quest, menu, speeds, town;
// The health of the whole land in percent. Worked out now and then, as it takes a while.
let health = null, healthOld = true, healthAt = 0;
const HEALTH_EVERY_MS = 2500;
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
// The coming hour, worked out in slices of so many milliseconds, and a save that is being written.
const SLICE = 3;
const clockwork = createClockwork(hourOf);
let lifeBefore = null, lifeOf = null, saving = null, pictureMs = 17, pressed = false;
// Pictures until the panels show the hour that has just begun: not at the moment it begins, when
// there is enough to do.
let panelsIn = 0;
let elapsedRunning = 0;
let lastFrame = 0;
let lastSave = 0;
let saveCount = 0;

// How long one hour takes on the start screen, where animals move calmly.
const BACKDROP_STEP_MS = 1500;

const narrow = window.matchMedia('(max-width: 700px)');

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function keepAchievements() {
  if (counting) saveAchievements(achievements.record()).catch((error) => console.error('The achievements could not be saved', error));
}

async function openAchievements() {
  try {
    const [pages, record] = await Promise.all([loadJournal(), loadAchievements()]);
    journal.load(pages);
    if (record) achievements.load(record);
    else {
      // The first time, what was done before there were medals counts as well.
      achievements.add('stars', shiningIn(journal));
      try { achievements.add('walked', Number(localStorage.getItem('micro-world-walked')) || 0); } catch { /* Counted from here on, then. */ }
    }
    counting = true;
  } catch (error) {
    console.error('The achievements could not be read', error);
  }
}

// Hands out medals that are due, and tells about them.
function countDeeds(now) {
  if (!counting || waiting || now - countedAt < COUNT_EVERY_MS) return;
  countedAt = now;
  const won = achievements.check(journal, world.story);
  if (!won.length) return;
  const [{ goal, tier, need }] = won, name = goal.name ?? goal.place.name;
  toast.show(won.length === 1
    ? { picture: drawMedal(goal.icon ?? 'globe', tier), title: `${TIER_NAMES[tier]} medal: ${name}`, text: goal.says ? goal.says(need) : `${need} of ${goal.all} living things found.`, open: () => deeds.open(goal.says ? 'goals' : 'species') }
    : { picture: drawMedal('medal', 'gold'), title: `${won.reduce((sum, one) => sum + one.medals, 0)} medals won`, text: won.slice(0, 3).map((one) => one.goal.name ?? one.goal.place.name).join(', ') + (won.length > 3 ? ' and more' : ''), open: () => deeds.open('goals') });
}

// One hour of the player's own world is over. before: the followed animal as it was.
function followLife(before) {
  achievements.follow(world);
  const news = writeStory(world, before);
  if (!news.length) return;
  let { story } = world;
  if (story.ended) { story = closeStory(world); achievements.keep(story); }
  const told = news.filter(isNews).at(-1);
  if (told) toast.show({ kind: 'life', picture: drawMedal('quill', 'life'), title: story.name, text: wordsOf(told, story), open: () => deeds.open('lives', story) });
  deeds.refresh();
}

// Puts the story of this world into the book, as nobody follows that animal any more.
function endStory(of) {
  if (of?.story) achievements.keep(closeStory(of));
}

async function save(slowly) {
  // The practice world of the tutorial is never kept.
  if (waiting) { unsaved = false; return; }
  finishSaving();
  // Never in the middle of an hour.
  if (slowly !== true) finishHour();
  keepAchievements();
  const id = ++saveCount;
  clearTimeout(saveTimer);
  unsaved = false;
  lastSave = performance.now();
  $('save').textContent = 'Saving…';
  let message = 'Saved';
  try {
    if (slowly === true) {
      saving = saveSlowly(world);
      await saving.saved;
    } else await saveWorld(world);
  } catch (error) {
    console.error('Save failed', error);
    message = 'Not saved';
    unsaved = true;
  }
  if (id !== saveCount) return;
  $('save').textContent = message;
  $('save').classList.toggle('problem', unsaved);
  $('more').classList.toggle('flag', unsaved);
  $('more').title = unsaved ? 'Menu. Your world could not be saved' : 'Menu';
}

function setRunning(on) {
  running = on;
  setIcon($('play'), on ? 'pause' : 'play', on ? 'Pause (Space)' : 'Play (Space)');
  photo.showPlay(on);
}

function togglePlay() {
  setRunning(!running);
  if (!running) save();
}

function setSpeed(speed) {
  world.speed = speed;
  $('speed').textContent = `${speed}×`;
  $('speed').setAttribute('aria-label', `Speed ${speed} times. Choose another`);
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
const villager = () => world.village?.people.find((one) => one.id === selectedId) ?? null;

function select(id) {
  selectedId = id;
  if (id) { soilCard.show(world, null); if (!villager()) town.showBuilding(null); }
  if (!id && following) setFollowing(false);
  showCard();
}

// Hidden when nothing is selected, and while God Mode needs the space.
function showCard() {
  const animal = selected();
  const busy = godMode.on || blueprint.on;
  $('animal').hidden = !animal || busy;
  if (animal) updateAnimalCard(animal, world);
  lifeForm.update(world, busy ? null : animal);
  soilCard.update(world, busy);
  showTools();
  if (!busy && !care.picked && !town.holding) view.showBrush(soilCard.place ? [soilCard.place] : []);
}

// Clicking open ground or water shows how it is doing, unless the camera is following an animal.
function selectSoil(place) {
  if (following || !soilCard.show(world, place)) return;
  town.showBuilding(null);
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
const hourLength = () => (walk.resting ? walk.hour : Math.max(walk.on ? walk.hour : 0, hourMs(world.clock.hour, timeSettings.time)));
// An animal that is about to bolt from someone close by does not wait for the hour to end.
// Only every other hour is cut short, so time never races while someone stands in a crowd.
let hurried = false, hurrying = false;
const HASTY = ['flee', 'leave'];
const bolting = () => walk.on && !walk.resting && !hurried && world.organisms.some((o) => {
  if (!o.alive || ['flee', 'hide'].includes(o.state)) return false;
  const next = reactionTo(world, o);
  return next !== o.state && HASTY.includes(next);
});

// What can be heard from where the walker stands: the nearest water, and the animals around.
function surroundings() {
  const { x, y, yaw, speed, grounded, wet, step } = walk.place;
  let water = 9;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const cell = cellAt(world, Math.floor(x) + dx, Math.floor(y) + dy);
    if (cell?.type === 'water') water = Math.min(water, Math.hypot(dx, dy) * (cell.river === undefined ? 1.8 : 1));
  }
  walk.water = water;
  return { x, y, yaw, water, listening: walk.listening, engine: walk.engine, cue: walk.cue, warning: walk.warning, steps: !walk.riding && walk.splashes === null && grounded && speed > 0.3 ? step : null, wet, ground: walk.swims ? 'swim' : wet ? 'water' : walk.ground, splashes: walk.splashes, fire: walk.fire, animals: world.organisms, bee: view.beeNear(x, y, yaw), onCall: walk.heard };
}

function finishSaving() {
  saving?.work(Infinity);
  saving = null;
}
function beginHour() {
  finishSaving();
  lifeBefore = waiting ? null : watchStory(world);
  lifeOf = world.story;
  clockwork.begin(world, log.report);
}
function endHour() {
  if (!clockwork.on) beginHour();
  clockwork.end();
  view.turn();
  // Someone may have begun to follow another animal while this hour was being worked out.
  if (!waiting) followLife(world.story === lifeOf ? lifeBefore : null);
}
// Brings a half worked out hour to its end, a little early.
function finishHour() {
  if (!clockwork.on) return;
  endHour();
  accumulator = 0;
  view.refreshPlants();
}
// Just before the hour is needed, in as many pictures as that takes. Not any sooner, so that
// animals still answer at once to whoever comes near.
function workAhead(haste) {
  if (saving) {
    if (saving.work(SLICE)) saving = null;
    return;
  }
  // Whoever builds changes the world with every picture, so then each hour is done in one go.
  if (pressed && (godMode.on || care.picked)) return;
  const pictures = Math.max(1, Math.floor((hourLength() - accumulator) / (world.speed * haste) / pictureMs) - 1);
  if (!clockwork.on) {
    // A little early, as some hours take longer than others.
    if ((clockwork.left * 1.6) / SLICE < pictures) return;
    beginHour();
  }
  clockwork.work(Math.max(SLICE, clockwork.left / pictures));
}
// Before anyone may change the world.
function settle() {
  if (walk.on) return;
  finishSaving();
  clockwork.settle();
}

function showWorld(next) {
  finishSaving();
  if (clockwork.on) clockwork.end();
  // Another world takes its place for good, so the story of its animal ends here.
  if (world !== next && !waiting) endStory(world);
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
  town.setWorld(world);
  health = null;
  looking = null;
  healthOld = true;
  healthAt = 0;
  blueprint.setWorld(world);
  dashboard.setWorld(world);
  setSpeed(SPEEDS.includes(world.speed) ? world.speed : 1);
  setFollowing(false);
  view.resetView();
  setRunning(false);
  updatePanels();
}

// Only what is new, because the browser lays out and paints again whatever is written.
const write = (element, text) => { if (element.textContent !== text) element.textContent = text; };
const entitle = (element, text) => { if (element.title !== text) element.title = text; };
let timeDrawn = '';

function updatePanels() {
  panelsIn = 0;
  const { day, hour } = world.clock;
  write($('name'), world.name);
  write($('clock'), town.on ? town.clock() : `Day ${day} — ${String(hour % 12 || 12).padStart(2, '0')}:00 ${hour < 12 ? 'AM' : 'PM'}`);
  const { weather } = world;
  const [picture, warmth] = $('weather').children;
  const season = seasonOf(day, world).name, sky = weatherName(weather);
  const time = timePicture(world.clock);
  if (time !== timeDrawn) $('time-picture').innerHTML = timeDrawn = time;
  write(picture, weatherPicture(season, weather.type, sky));
  write(warmth, `${Math.round(weather.temperature)} °C`);
  entitle($('weather'), `${season}, ${sky.toLowerCase()}, ${warmth.textContent}`);
  const wind = windSpeed(world);
  write($('wind').lastElementChild, `${wind.speed} km/h`);
  entitle($('wind'), `Wind: ${wind.name.toLowerCase()}, ${wind.speed} km/h`);
  entitle($('time'), season);
  if (selectedId && !selected() && !villager()) select(null);
  else showCard();
  updatePopulation(world, census(world));
  updateLevel(world);
  care.update(world);
  quest.update(world, health);
  town.update();
  healthOld = true;
  const purse = world.levels?.care;
  $('points').hidden = !purse;
  if (purse) $('points').lastElementChild.textContent = purse.points.toLocaleString();
  showTools();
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

// Which tools and actions are in use, and which are of use in this world.
function showTools() {
  const { levels } = world, bought = Boolean(levels?.care);
  if (town.on) {
    rail.show({ open: [town.page], flagged: [], hidden: RAIL.village });
    dock.show({ ...Object.fromEntries(['inspect', 'plant', 'pond', 'species', 'photo-button'].map((id) => [id, { hidden: true }])), 'blueprint-button': { on: blueprint.on } });
    return;
  }
  const page = levels ? care.tab : godMode.tab, held = levels ? care.picked : godMode.held;
  const goalOpen = levels ? updateLevel.isOpen() : quest.on;
  rail.show({
    open: [page, goalOpen && 'quests'].filter(Boolean),
    flagged: [...(levels ? care.flagged : []), ...(levels?.ready || levels?.care?.trouble ? ['quests'] : [])],
    // Levels from before there were points have no shop.
    hidden: [...RAIL.others, ...(levels && !bought ? ['build', 'fauna', 'flora'] : [])],
  });
  const tree = levels ? 'tree' : godMode.tree;
  const known = levels ? 'Tree' : TREES[tree].short ?? TREES[tree].name;
  const locked = levels && openLevel('pond') > levels.number;
  const hidden = Boolean(levels) && !bought;
  dock.show({
    inspect: { on: !godMode.on && !blueprint.on && !care.picked },
    plant: { on: held === tree, name: `Plant ${known.includes(' ') ? 'Tree' : known}`, about: levels ? `Plant a tree: ${costOf('tree')} Bio-Points` : `Plant ${TREES[tree].plural}`, hidden },
    pond: { on: held === 'pond', about: locked ? `Ponds open at level ${openLevel('pond')}` : levels ? `Dig a pond: ${costOf('pond')} Bio-Points` : 'Dig a pond', disabled: Boolean(locked), hidden },
    species: { on: page === 'fauna', hidden },
    'blueprint-button': { on: blueprint.on },
  });
}

// Eco-Health, the same figure as in the dashboard.
// It is worked out a little at a time.
let looking = null;
function updateHealth(now) {
  if (walk.on || photo.on) return;
  if (!looking) {
    if (!healthOld || now - healthAt < HEALTH_EVERY_MS || panelsIn) return;
    healthOld = false;
    healthAt = now;
    looking = surveyWorld(world, tracks).lookAtHealth();
    return;
  }
  let share;
  for (const until = performance.now() + 1.5; share === undefined;) {
    share = looking.next().value;
    if (performance.now() >= until) break;
  }
  if (share === undefined) return;
  looking = null;
  health = Math.round(share * 100);
  write($('eco').lastElementChild, `${health}%`);
  const state = healthName(share).toLowerCase();
  if ($('eco').dataset.state !== state) $('eco').dataset.state = state;
  quest.update(world, health);
}

// Only one panel at a time beside the rail.
function openTool(id) {
  if (town.on) {
    blueprint.toggle(false);
    if (id === 'diorama') { town.open(null); return photo.toggle(true); }
    return town.open(id);
  }
  if (id === 'quests') return world.levels ? updateLevel.toggle() : quest.toggle();
  blueprint.toggle(false);
  if (world.levels) return care.open(care.tab === id ? null : id);
  return godMode.show(id);
}

// Puts every tool down, so that a click looks at things again.
function inspect() {
  town.open(null);
  town.showBuilding(null);
  godMode.toggle(false);
  blueprint.toggle(false);
  care.drop();
  care.open(null);
}

function act(id) {
  if (id === 'inspect') return inspect();
  if (id === 'blueprint-button') { town.open(null); return blueprint.toggle(); }
  if (id === 'walk-button') return goWalking();
  if (id === 'safari-button') return goWalking(true);
  if (id === 'photo-button') return photo.toggle(true);
  if (id === 'species') return openTool('fauna');
  if (!world.levels) return godMode.take(id === 'plant' ? godMode.tree : 'pond');
  care.open(null);
  return care.take(id === 'plant' ? 'tree' : 'pond');
}

// asRide: in the jeep, along its road.
async function goWalking(asRide = false) {
  photo.toggle(false);
  inspect();
  dashboard.toggle(false);
  updatePopulation.close();
  select(null);
  if (following) setFollowing(false);
  if (!await walk.open(world, view.centre, asRide) && asRide) hints.say('There is no room for a jeep road here yet. It needs more open land.');
}

// The glowing areas appear once a level is complete, and make way for God Mode.
function updateEdges() {
  const poor = world.levels?.care && !canPay(world, nextLandCost(world));
  const spots = walk?.on || photo.on || godMode.on || blueprint.on || poor ? [] : availableSpots(world);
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
  $('achievements-button').disabled = true;
  view.setMenu(false);
  const { world: kind } = LESSONS.find((lesson) => lesson.id === id);
  showWorld(kind === 'levels' ? generateLevels(PRACTICE_SEED) : generateWorld(PRACTICE_SEED, 'Practice Forest'));
  clearView();
  rail.unfold();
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
  $('achievements-button').disabled = false;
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
    layer: blueprint.layer,
    god: godMode.on,
    tab: godMode.tab,
    menu: menu.on,
    wet: Boolean(world.weather.forced) && isWet(world.weather.type),
    goal: !$('goal').hidden,
    shop: care.tab,
    chain: care.chained,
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
  town.open(null);
  town.showBuilding(null);
  walk.stop();
  photo.toggle(false);
  menu.close();
  speeds.close();
  godMode.toggle(false);
  blueprint.toggle(false);
  dashboard.toggle(false);
  care.drop();
  care.open(null);
  select(null);
  soilCard.show(world, null);
  updatePopulation.close();
  showCard();
}

// The player's world waits, saved, while the start screen is open.
function showBackdrop() {
  walk.stop();
  photo.toggle(false);
  menu.close();
  speeds.close();
  // On the first screen the player's world has not been opened yet.
  if (world && backdrop) {
    if (running || unsaved) save();
    setRunning(false);
    town.setWorld(null);
    godMode.toggle(false);
    blueprint.toggle(false);
    dashboard.toggle(false);
    care.drop();
    care.open(null);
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
  const limit = FRAMES[graphics.values.frames];
  if (limit && now - lastFrame < 1000 / limit - 3) return undefined;
  // Clamping means time spent in a hidden tab is never simulated.
  const elapsed = Math.min(now - lastFrame, MAX_FRAME_MS);
  pictureMs += (elapsed - pictureMs) * 0.1;
  lastFrame = now;
  // It covers everything, so nothing behind it moves or needs drawing.
  if (explorer.isOpen) return undefined;
  if (startMenu.isOpen) {
    $('hint').hidden = true;
    // Under the first screen the forest is drawn a few times, to have it ready, and then rests.
    if (startMenu.isCovered && view.settled && (settled += 1) > 24) return sound.update(backdrop, true);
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
      endHour();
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
      if (panelsIn) updatePanels();
      panelsIn = 2;
    }
    // Best right after an hour has ended, when the next has not begun.
    if (now - lastSave > AUTOSAVE_MS && !clockwork.on) save(true);
    if (!ticked && panelsIn && --panelsIn === 0) updatePanels();
    else if (!ticked) workAhead(rush ? 4 : 1);
  }
  town.frame();
  if (walk.on) walk.update(now, { ...world.clock, progress: Math.min(1, accumulator / hourLength()), warmth: `${Math.round(world.weather.temperature)}°C`, sky: weatherName(world.weather) });
  sound.update(world, running, walk.on ? surroundings() : null);
  godMode.update(now);
  blueprint.update(now);
  dashboard.update(now);
  updateHealth(now);
  countDeeds(now);
  tutorial.update(now);
  hints.update(now, { running, busy: tutorial.on || photo.on || town.holding || Boolean(care.picked) || godMode.on || blueprint.on || dashboard.on || walk.on || Boolean(document.querySelector('dialog[open]')) || (narrow.matches && ['village', 'village-card', 'population', 'animal', 'soil', 'shop'].some((id) => !$(id).hidden)) });
  view.draw(Math.min(1, accumulator / hourLength()), elapsedRunning, godMode.on || blueprint.on || photo.on ? null : selectedId);
  photo.drawn();
  walk.drawn();
  return undefined;
}

// A click selects the nearest animal; a drag only moves the camera.
function bindPicking(canvas) {
  let down = null;
  canvas.addEventListener('pointerdown', (event) => { down = event.button === 0 && event.isPrimary ? [event.clientX, event.clientY] : null; });
  canvas.addEventListener('pointerup', (event) => {
    if (!down || godMode.on || walk.on || photo.on || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > (event.pointerType === 'touch' ? 12 : 5)) return;
    if (town.placing) return town.place(event);
    if (town.holding) return undefined;
    if (care.picked) return care.use(view.pickCell(event.clientX, event.clientY));
    if (blueprint.on) return blueprint.inspect(view.pickCell(event.clientX, event.clientY));
    const piece = view.pickEdge(event.clientX, event.clientY);
    if (piece !== null) return growLand(piece);
    const id = view.pick(event.clientX, event.clientY);
    const building = !id && view.pickBuilding(event.clientX, event.clientY);
    if (building) { select(null); soilCard.show(world, null); showCard(); town.showBuilding(building.id); return undefined; }
    if (id) { select(id); if (villager()) town.showPerson(id); }
    else selectSoil(view.pickCell(event.clientX, event.clientY, true));
    return undefined;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (walk.on || photo.on) return;
    if (care.picked) { if (!event.buttons && event.pointerType !== 'touch') care.hover(view.pickCell(event.clientX, event.clientY)); }
    else if (edgesShown && !event.buttons) view.hoverEdge(view.pickEdge(event.clientX, event.clientY));
  });
}

// On upright phones, cards open over the bottom of the map.
function watchCards() {
  const cards = ['population', 'dashboard', 'animal', 'soil', 'blueprint', 'god-mode', 'shop', 'village', 'village-card'].map($);
  const measure = () => view.setCovered(narrow.matches ? Math.max(...cards.map((card) => card.offsetHeight)) : 0);
  const observer = new ResizeObserver(measure);
  for (const card of cards) observer.observe(card);
  narrow.addEventListener('change', measure);
  // The tools stay clear of the lesson, however long its words are.
  new ResizeObserver(() => document.body.style.setProperty('--lesson', `${$('lesson').offsetHeight}px`)).observe($('lesson'));
}

function bindControls() {
  // Set up first, as everything else shows itself on them.
  rail = createRail({ root: $('rail'), onPick: openTool });
  dock = createDock({ root: $('dock'), onPick: act });
  const refresh = () => { if (world && !startMenu?.isOpen) showTools(); };
  quest = createQuestCard({ panel: $('quest'), onToggle: refresh });
  photo = createPhoto({
    root: $('photo'),
    canvas: $('world'),
    fileName: () => `micro-world-day-${world.clock.day}.png`,
    onPlay: togglePlay,
    onToggle(on) {
      if (on) { inspect(); dashboard.toggle(false); updatePopulation.close(); menu.close(); speeds.close(); }
      updateEdges();
    },
  });
  setIcon($('more'), 'menu', 'Menu');
  menu = createPopover({ button: $('more'), panel: $('menu'), canvas: $('world') });
  speeds = createPopover({ button: $('speed'), panel: $('speeds'), canvas: $('world') });
  $('eco').prepend(drawIcon('heart'));
  $('points').prepend(drawIcon('coin'));
  $('points').title = 'Bio-Points: earned each day, and spent in the shop';
  $('points').addEventListener('click', () => { blueprint.toggle(false); care.open(care.tab ? null : 'fauna'); });
  const land = document.createElement('div');
  updatePopulation = createPopulationPanel({ bar: $('counts'), panel: $('population'), onSelectSpecies: selectNext, onExplore: (id) => explorer.open(id), onOpen: () => dashboard.toggle(false) });
  soilCard = createSoilCard({ panel: $('soil'), onClose: () => { soilCard.show(world, null); showCard(); } });
  updateLevel = createLevelPanel({ panel: $('goal'), land, onToggle: refresh, onGrow: growLand, onPoint: (id) => view.hoverEdge(id) });
  care = createCarePanel({
    goal: $('goal'),
    panel: $('shop'),
    land,
    bar: $('care-bar'),
    view,
    onToggle: refresh,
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
      if (narrow.matches) { care.open(null); updateLevel.close(); }
    },
  });
  town = createVillageMode({
    panel: $('village'),
    card: $('village-card'),
    quest: $('village-quest'),
    bar: $('village-tool'),
    label: $('place-label'),
    chips: $('village-bar'),
    canvas: $('world'),
    view,
    toast: () => toast,
    onChange() { dashboard.changed(); updatePanels(); },
    onSave() {
      unsaved = true;
      kept = false;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 600);
    },
    onToggle: refresh,
    onSelect(id) { if (world) select(id); },
    onFollow() {
      setFollowing(!following);
      if (!following) view.resetView();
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
    photo.toggle(false);
    resume = running;
    if (running) togglePlay();
    saveMenu.open();
  };
  setIcon($('saves-button'), 'save', 'Save or open a world');
  $('saves-button').addEventListener('click', () => { menu.close(); openSaves(); });
  const showWide = () => setIcon($('wide'), 'wide', document.fullscreenElement ? 'Leave full screen' : 'Full screen');
  showWide();
  $('wide').hidden = !document.fullscreenEnabled;
  $('wide').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
  document.addEventListener('fullscreenchange', showWide);
  window.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
    event.preventDefault();
    openSaves();
  });
  $('wind').prepend(drawIcon('wind'));
  setIcon($('journal-button'), 'book', 'Field journal');
  $('journal-button').addEventListener('click', () => { menu.close(); book.open(world?.biome); });
  setIcon($('achievements-button'), 'medal', 'Achievements');
  $('achievements-button').addEventListener('click', () => { menu.close(); deeds.open(); });
  setIcon($('home'), 'home', 'Start screen');
  $('home').addEventListener('click', () => startMenu.open());
  const showSound = () => {
    setIcon($('sound'), sound.isMuted('weather') ? 'muted' : 'sound', sound.isMuted('weather') ? 'Turn nature sounds on' : 'Mute nature sounds');
    setIcon($('music'), sound.isMuted('music') ? 'musicOff' : 'music', sound.isMuted('music') ? 'Turn music on' : 'Mute music');
  };
  hints = createHints({
    root: $('hint'),
    state: () => ({ world, selected: Boolean(selectedId), animal: !$('life').hidden, following, ground: Boolean(soilCard.place), dashboard: dashboard.on, blueprint: blueprint.on, god: godMode.on, population: !$('population').hidden }),
  });
  explorer = createExplorer({ dialog: $('explorer'), sound });
  book = createJournalBook({ dialog: $('journal'), journal, sound });
  toast = createToast({ root: $('toast'), held: () => photo.on || startMenu.isOpen || tutorial.on || Boolean(document.querySelector('dialog[open]')) });
  deeds = createAchievementsBook({
    dialog: $('achievements'),
    achievements,
    journal,
    world: () => waiting?.world ?? world,
    canShow: () => !startMenu.isOpen && !waiting,
    onJournal: (biome) => book.open(biome),
    onShow(animal) {
      clearView();
      select(animal.id);
      setFollowing(true);
    },
    onStop() {
      endStory(waiting?.world ?? world);
      showCard();
      save();
    },
  });
  lifeForm = createLifeForm({
    button: $('life'),
    form: $('life-form'),
    mayFollow: () => !waiting,
    onRead: () => deeds.open('lives'),
    onBegin(animal, name) {
      endStory(world);
      beginStory(world, animal, name);
      showCard();
      save();
    },
  });
  openAchievements();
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
    onAchievements: () => deeds.open('goals'),
    medals: () => (achievements.won ? `${achievements.won} of ${ALL} medals` : 'Goals, species found and life stories'),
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
      else if (mode === 'village') { enterWorld(generateVillage(newSeed())); town.open('village'); }
      else enterWorld((mode === 'levels' ? generateLevels : generateEmpty)(newSeed()));
      // An empty land is there to be filled.
      if (mode === 'free') godMode.show('flora');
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
    button.addEventListener('click', () => { setSpeed(speed); speeds.close(); $('speed').focus(); });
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
    bar: $('god-bar'),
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
      if (on) blueprint.toggle(false);
      if (on && following) setFollowing(false);
      showCard();
      updateEdges();
    },
  });
  blueprint = createBlueprint({
    panel: $('blueprint'),
    view,
    tracks,
    onToggle(on) {
      if (on) { godMode.toggle(false); care.drop(); care.open(null); }
      if (on && following) setFollowing(false);
      showCard();
      updateEdges();
    },
  });
  walk = createWalk({
    root: $('walk'),
    canvas: $('world'),
    view,
    journal: {
      nameOf: (sight) => (sight.id && !world.organisms.some((o) => o.id === sight.id && o.alive) ? null : sight.id && sight.id === world.story?.id ? world.story.name : nameOf(sight)),
      has: journal.has,
      count: () => Object.values(journal.counts(biomeOf(world))).reduce((sum, { found, all }) => ({ found: sum.found + found, all: sum.all + all }), { found: 0, all: 0 }),
      note: (sight, picture) => {
        if (picture?.stars === 3 && !waiting) achievements.add('stars');
        return journal.note(sight, world, $('weather').title.split(',')[1].trim(), picture);
      },
      open: () => book.open(world.biome),
    },
    onObserve: select,
    onMoved(metres, byJeep) { if (!waiting) achievements.add(byJeep ? 'driven' : 'walked', metres); },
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
  window.addEventListener('keydown', (event) => {
    if (startMenu.isOpen || walk.on || !['KeyV', 'KeyP', 'KeyG'].includes(event.code) || event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || event.target.closest?.('input, select')) return;
    if (event.code === 'KeyV') goWalking();
    else if (event.code === 'KeyG') goWalking(true);
    else photo.toggle();
  });
  dashboard = createDashboard({
    panel: $('dashboard'),
    log,
    tracks,
    onShowLayer: (id, species) => blueprint.showLayer(id, species),
    onToggle(on) {
      $('eco').setAttribute('aria-pressed', String(on));
      if (on) updatePopulation.close();
    },
  });
  $('eco').addEventListener('click', () => dashboard.toggle());
  window.addEventListener('keydown', (event) => {
    if (startMenu.isOpen || walk.on || photo.on || !['b', 'd'].includes(event.key.toLowerCase()) || event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || event.target.closest?.('input, select')) return;
    (event.key.toLowerCase() === 'b' ? blueprint : dashboard).toggle();
  });
  window.addEventListener('keydown', (event) => {
    if (startMenu.isOpen || walk.on || event.code !== 'Space' || event.repeat || document.querySelector('dialog[open]') || event.target.closest?.('button, summary')) return;
    event.preventDefault();
    togglePlay();
  });
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'input', 'change']) {
    window.addEventListener(type, () => {
      if (type === 'pointerdown') pressed = true;
      if (type === 'pointerup') pressed = false;
      settle();
    }, true);
  }
  window.addEventListener('pointercancel', () => { pressed = false; }, true);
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
