import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { WATER_LEVEL } from '../config.js';
import { FRAMES, graphics } from '../core/graphics.js';
import { calm } from '../core/calm.js';
import { RAIN } from '../data/rain.js';
import { MOON_DAYS } from '../data/pictures.js';
import { BUILT, cellAt, isIce, isRiver, isWet, landBounds } from '../world/grid.js';
import { homeOf } from '../world/site.js';
import { createAir } from './air.js';
import { createAmbience } from './ambience.js';
import { createBeyond } from './beyond.js';
import { createContact } from './contact.js';
import { EXPANSIONS } from '../data/levels.js';
import { createEdges } from './edges.js';
import { createFishView } from './fish.js';
import { createHeatmap } from './heatmap.js';
import { createHerd } from './herd.js';
import { flowOf, mudOf } from '../simulation/ground.js';
import { isInside } from '../simulation/nests.js';
import { isSnowing, lightOf } from '../simulation/weather.js';
import { createGrass, createMushrooms, createRocks, fadeRocks, tintPlants } from './plants.js';
import { createCrows } from './crows.js';
import { createFlames } from './flames.js';
import { createLightning } from './lightning.js';
import { createNestView } from './nests.js';
import { createParticles } from './particles.js';
import { createPond } from './pond.js';
import { createPrecipitation } from './precipitation.js';
import { createSky } from './sky.js';
import { createSongbirds } from './songbirds.js';
import { createFlowers } from './flowers.js';
import { createPollinators } from './pollinators.js';
import { createPerson } from './person.js';
import { createCanoes } from './canoe.js';
import { createCamp } from './camp.js';
import { mooringsOf } from '../core/boat.js';
import { tentBlocks } from '../core/camp.js';
import { createFireflies } from './fireflies.js';
import { createJeep, EYES_AT_WHEEL, EYES_IN_JEEP } from './jeep.js';
import { planSafari } from '../core/safari.js';
import { prepareShaders } from './prepare.js';
import { createTracks, PRINTS } from './tracks.js';
import { createRests } from './rests.js';
import { INSECTS_OF } from '../data/meadow.js';
import { createRiverView } from './river.js';
import { leafUniforms } from './leaf-cards.js';
import { createTrail, trailUniforms } from './trail.js';
import { createWorn } from './worn.js';
import { createUndergrowth } from './undergrowth.js';
import { createTerrain, surfaceHeight, zoneView } from './terrain.js';
import { createDrips, createFallingLeaves, createTrees, fadeTrees } from './trees.js';
import { createWaterView } from './water.js';
import { mapLand, updateLand, wetUniforms } from './wet.js';
import { waterUniforms } from './water-light.js';
import { createVillageView } from './village.js';
import { clearUniforms, createWind, WIND_DIRECTION } from './wind.js';

// Sky and light at key hours; values in between are blended. above and below: the light that the
// sky and the ground give back. At night only the moon and the stars are left, which is so little
// that colours fade to blue and grey.
const DAY = { above: '#ffffff', below: '#7d6a4f' }, NIGHT = { above: '#7d9be0', below: '#1d2742' }, TWILIGHT = { above: '#b4b6e6', below: '#4b4656' };
const SKY = [
  { hour: 0, sky: '#060b18', sun: '#8aa9f0', power: 0.3, ambient: 0.15, ...NIGHT },
  { hour: 4.6, sky: '#0a1224', sun: '#8aa9f0', power: 0.3, ambient: 0.16, ...NIGHT },
  { hour: 5.7, sky: '#5a5a7e', sun: '#d9a3a0', power: 0.9, ambient: 0.55, ...TWILIGHT },
  { hour: 7, sky: '#f0c5a0', sun: '#ffc68f', power: 2.2, ambient: 1.3, ...DAY },
  { hour: 10, sky: '#bfe0e2', sun: '#fff1d6', power: 3, ambient: 1.6, ...DAY },
  { hour: 16, sky: '#c4e0da', sun: '#ffeccb', power: 3, ambient: 1.6, ...DAY },
  { hour: 18.5, sky: '#eda583', sun: '#ff9e66', power: 2, ambient: 1.2, ...DAY },
  { hour: 19.7, sky: '#4a4468', sun: '#c98f98', power: 0.9, ambient: 0.5, ...TWILIGHT },
  { hour: 20.6, sky: '#0a1224', sun: '#8aa9f0', power: 0.3, ambient: 0.16, ...NIGHT },
  { hour: 24, sky: '#060b18', sun: '#8aa9f0', power: 0.3, ambient: 0.15, ...NIGHT },
].map((k) => ({ ...k, ...Object.fromEntries(['sky', 'sun', 'above', 'below'].map((part) => [part, new THREE.Color(k[part])])) }));
// Share of that light which is left when there is no moon in the sky.
const MOONLESS = { power: 0.12, ambient: 0.72 };
// From high above the eye takes in more of the land, so a little more of it shows at night.
const FROM_ABOVE = 1.75;

// The sun hands over to the moon at dusk and takes over again at dawn. The light fades
// out for the change, so shadows never jump. HANDOVER is how many hours that takes.
const DAWN = 5.7, DUSK = 19.7, HANDOVER = 1.3;

// How much clouds hide the sun, from 0 to 1.
const gloomOf = (weather) => (1 - lightOf(weather)) * 1.49;
const HAZE = new THREE.Color('#ecd6a0');
const CLOUD = new THREE.Color('#93a0a6');
const STORM = new THREE.Color('#5d6a75');
// Mist starts to rise when it rains harder than this.
const MIST_FROM = 0.6;
// While land is being dug or painted, it is redrawn at most this often.
const REBUILD_MS = 90;

// The start screen looks across the lake from one side, in early morning light.
const MENU_HOUR = 7.7;
const MENU_FOG = { near: 26, far: 88 };
const NO_FOG = 100000;
// How the settings change things, from the lightest to the finest: the size of the shadow
// picture, how far one sees on the ground, how many drops and specks there are, how long
// reflections last, and how many dots are drawn.
const SHADOW_SIZES = [0, 1024, 2048], REACHES = [48, 90, 150], EFFECTS = [0.25, 0.6, 1], MIRRORED = [0, 2, 1], DOTS = [0.6, 0.8, 1];
// How far shadows are drawn around someone on the ground.
const SHARP = 24;

// Blueprint Mode has its own even light, so colours read the same at any hour.
const BLUEPRINT_HOUR = 12;
const BLUEPRINT_SKY = '#0f2a44';

// Space beside the land for the places where it can grow.
const roomBeside = (levels) => (!levels ? 0 : levels.owned ? 7 : levels.grown.length < EXPANSIONS ? 10 : 0);

export function createRenderer(canvas, { onLightning }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  // Asking each shader for its faults would make the browser wait for it. Open the game with ?check to see them.
  renderer.debug.checkShaderErrors = new URLSearchParams(window.location.search).has('check');
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  // Always present, because switching fog on and off would recompile every shader.
  scene.fog = new THREE.Fog('#ffffff', NO_FOG, NO_FOG + 1);
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 300);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = 4;
  controls.maxDistance = 170;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.42;

  const ambient = new THREE.HemisphereLight('#ffffff', '#7d6a4f');
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  // Redrawn every other frame, which nobody sees and saves a lot of work.
  sun.shadow.autoUpdate = false;
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 });
  scene.add(ambient, sun, sun.target);

  // Floats above the selected animal.
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.4, 4).rotateX(Math.PI),
    new THREE.MeshBasicMaterial({ color: '#ffd05c' }),
  );
  scene.add(marker);

  let world = null, terrain = null, pond = null, grass = null, flowers = null, mushrooms = null, rocks = null, trees = null, herd = null;
  let groundChanged = false;
  // How often rain and rivers had changed the land when it was last drawn.
  let shapeDrawn = 0;
  let builtAt = 0;
  let sunAway = 55;
  let following = false;
  const shift = new THREE.Vector3();
  const projected = new THREE.Vector3();

  // Shows where the current tool would work.
  const brush = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: '#ffe08a', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  brush.frustumCulled = false;
  // Above the colours of Blueprint Mode.
  brush.renderOrder = 4;
  scene.add(brush);
  const precipitation = createPrecipitation();
  scene.add(precipitation.group);
  const heavens = createSky({ detail: touch ? 0.5 : 1 });
  scene.add(heavens.clouds, heavens.dome);
  const tracks = createTracks();
  scene.add(tracks.glow, tracks.mesh);
  const rests = createRests();
  const trail = createTrail(), worn = createWorn(), undergrowth = createUndergrowth();
  scene.add(rests.group, undergrowth.group);
  const lightning = createLightning();
  scene.add(lightning.mesh);
  const wind = createWind();
  scene.add(wind.group);
  const leaves = createFallingLeaves();
  const fireflies = createFireflies();
  scene.add(fireflies.points);
  scene.add(leaves.mesh);
  const drips = createDrips();
  scene.add(drips.points);
  const water = createWaterView();
  const river = createRiverView(water);
  // Fewer dots and birds on phones.
  const particles = createParticles({ detail: touch ? 0.5 : 1 });
  const songbirds = createSongbirds({ detail: touch ? 0.5 : 1 });
  const crows = createCrows();
  const flames = createFlames();
  const pollinators = createPollinators();
  scene.add(particles.points, pollinators.group, songbirds.group, crows.group, flames.group);
  const air = createAir({ detail: touch ? 0.6 : 1 });
  scene.add(air.group);
  const sunWay = new THREE.Vector3();
  const contact = createContact();
  let struck = new WeakSet();
  const lit = new THREE.Color();
  const fishView = createFishView({ onSplash: (x, z, strength) => { water.ripple(x, z, strength); particles.splash(x, z, strength); } });
  scene.add(river.group, water.group, fishView.group);
  // Reflections are redrawn every few frames, and less often on a slow computer.
  const pace = { speed: 1, last: 0, average: 16, frame: 0, checked: 0 };
  let sharpness = 1;
  const slide = { covered: 0, shown: 0 };
  const edges = createEdges();
  scene.add(edges.group);
  const ambience = createAmbience();
  scene.add(ambience.group);
  const nests = createNestView();
  scene.add(nests.group);
  const heatmap = createHeatmap();
  scene.add(heatmap.mesh);
  const village = createVillageView();
  scene.add(village.group);
  let blueprint = false;
  let menu = false;
  // Seen through the eyes of someone in the forest: where they stand and look.
  let walking = false;
  const eyes = { x: 0, y: 0, h: 0, yaw: 0, tilt: 0, away: 0, body: null };
  // Seen from behind: how far away the camera is now, and where the last footprint was.
  const person = createPerson(), behind = { far: 0, print: null };
  // On a safari: the jeep, the road it follows, and when its wheels last threw something up.
  const jeep = createJeep();
  let road = null, thrown = 0;
  scene.add(person.group, jeep.group, jeep.driver);
  // On foot: the canoes on the shores, and the camp.
  const canoes = createCanoes(), camp = createCamp();
  let moored = [], burning = null, stroke = 0, wake = null;
  canoes.group.visible = camp.group.visible = false;
  scene.add(canoes.group, camp.group);
  const beyond = createBeyond();
  scene.add(beyond.group);
  let trunks = null;
  const sky = { gloom: 0, haze: 0, mist: 0, last: 0, flash: 0 };
  const cloud = new THREE.Color();
  const middle = new THREE.Vector3();
  // Fewer drops on phones.
  const detail = touch ? 0.5 : 1;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function buildGround() {
    if (terrain) {
      scene.remove(terrain.group, grass.group, flowers.group, mushrooms.group, rocks, trees.group, pond.group);
      pond.dispose();
      flowers.dispose();
      trees.dispose();
      // Land geometry belongs to one build; plant shapes and materials are shared.
      terrain.group.traverse((o) => o.geometry?.dispose());
      for (const mesh of [grass.group, ...mushrooms.group.children, ...rocks.children]) mesh.dispose();
    }
    terrain = createTerrain(world);
    for (const steps = worn.repaint(world); !steps.next().done;);
    grass = createGrass(world);
    flowers = createFlowers(world);
    mushrooms = createMushrooms(world);
    rocks = createRocks(world);
    trees = createTrees(world);
    nests.update(world);
    pond = createPond(world);
    contact.build(world);
    shadeGround();
    water.build(world);
    river.build(world);
    mapLand(world);
    air.build(world);
    precipitation.setLand(world);
    scene.add(terrain.group, grass.group, flowers.group, mushrooms.group, rocks, trees.group, pond.group);
    tintPlants(world);
    heatmap.clear();
    showDetails();
    trunks = null;
    if (walking) { comeCloser(true); settled = false; }
    // What was half done belonged to the old land.
    if (chores) chores = choresOf();
    village.refresh();
    groundChanged = false;
    shapeDrawn = world.shaped ?? 0;
    builtAt = performance.now();
  }

  function shadeGround() {
    contact.shade([...trees.shades(), ...rocks.userData.shades]);
  }

  // Every hour: a bolt comes down on a tree that was struck in the last one.
  function showStrikes() {
    for (const { tree, x, y, z, height } of trees.smouldering()) {
      if (tree.cause !== 'lightning' || struck.has(tree)) continue;
      struck.add(tree);
      lightning.hit({ x, y: y + height * 0.6, z });
    }
  }

  // What has to be drawn anew after every hour, a little of it in each picture.
  function* choresOf() {
    updateLand(world);
    yield* terrain.repaint();
    if (world.clock.hour % 6 === 0) yield* worn.repaint(world);
    if (walking) beyond.paint(terrain);
    yield;
    grass.update();
    yield;
    flowers.update();
    yield;
    mushrooms.update();
    pond.update();
    yield;
    trees.update();
    yield;
    showStrikes();
    flames.update(world);
    yield;
    nests.update(world);
    yield;
    if (world.village) { village.refresh(); trunks = null; yield; }
    if (world.clock.hour % 6 === 0) shadeGround();
    if (trees.full || (world.shaped ?? 0) !== shapeDrawn) groundChanged = true;
    tintPlants(world);
  }
  const CHORES_MS = 1.5;
  // The work of this hour, and whether another hour has begun before it was done.
  // They wait a few pictures, as the moment when an hour ends is a busy one.
  let chores = null, again = false, waits = 0;
  function doChores() {
    if (waits > 0) { waits -= 1; return; }
    for (const until = performance.now() + CHORES_MS; chores && performance.now() < until;) {
      if (!chores.next().done) continue;
      chores = again ? choresOf() : null;
      again = false;
    }
  }

  function refreshGround() {
    doChores();
    if (groundChanged && performance.now() - builtAt >= REBUILD_MS) buildGround();
  }

  // Small plants and weather would hide the colours of Blueprint Mode.
  function showDetails() {
    for (const o of [grass.group, flowers.group, pollinators.group, mushrooms.group, pond.group, precipitation.group, wind.group, leaves.mesh, fireflies.points, drips.points, particles.points, songbirds.group, crows.group, air.group, heavens.clouds, heavens.dome, tracks.mesh]) o.visible = !blueprint;
    flames.hidden = blueprint;
    heatmap.mesh.visible = blueprint;
  }

  function fadeScenery(on) {
    fadeTrees(on);
    fadeRocks(on);
  }

  function setBlueprint(on) {
    blueprint = on;
    if (!on) fadeScenery(false);
    showDetails();
  }

  // Trees are drawn solid when they are what the map is about.
  function paintHeatmap(values, layer) {
    if (groundChanged) buildGround();
    fadeScenery(!['trees', 'forest'].includes(layer.id));
    heatmap.paint(world, values, layer.ramp);
  }

  function setWorld(next) {
    world = next;
    fitSun();
    edges.show(world, []);
    village.setWorld(world);
    buildGround();
    if (herd) {
      scene.remove(herd.group);
      herd.dispose();
    }
    herd = createHerd(world, tracks, { onRun: (...at) => { if (!calm.matches && !blueprint) particles.kick(...at); }, heightAt: (_, x, y) => village.heightAt(x, y) });
    tracks.clear();
    heavens.reset();
    scene.add(herd.group);
    fishView.setWorld(world);
    leaves.clear();
    fireflies.clear();
    drips.clear();
    particles.clear();
    songbirds.reset();
    pollinators.reset();
    crows.reset(world);
    flames.update(world);
    struck = new WeakSet(trees.smouldering().map(({ tree }) => tree));
    water.reset();
    air.reset();
    precipitation.clear();
    wind.reset(world, calm.matches);
    sky.gloom = gloomOf(world.weather);
    sky.mist = 0;
    wetUniforms.wetness.value = world.weather.wet;
    sky.haze = world.weather.type === 'drought' ? 1 : world.weather.type === 'heatwave' ? 0.6 : 0;
    resetView();
  }

  // Shadows cover just the land, so they stay crisp on a small map.
  function fitSun() {
    const { x, y, radius } = landBounds(world);
    const reach = radius + 2;
    sun.target.position.set(x - world.size / 2, 0, y - world.size / 2);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    sunAway = Math.max(55, radius * 1.3);
    Object.assign(sun.shadow.camera, { near: 1, far: Math.max(130, sunAway + radius * 1.3) });
    sun.shadow.camera.updateProjectionMatrix();
    // The widest land needs a step further back.
    controls.maxDistance = Math.max(170, radius * 4);
    camera.far = Math.max(300, radius * 7);
    camera.updateProjectionMatrix();
  }

  // Looks towards the mountains, or they would stand in front of everything.
  function viewFrom() {
    const from = new THREE.Vector3(0.62, 0.62, 0.78);
    if (!world.river.length) return from;
    const [x, y] = world.river[0];
    const [ex, ey] = world.river.at(-1);
    for (let turn = 0; turn < 4 && from.x * (x - ex) + from.z * (y - ey) > -0.3 * Math.hypot(x - ex, y - ey); turn++) from.set(-from.z, from.y, from.x);
    return from;
  }

  // The side from which the fewest trees stand in front of the village, and rather steep.
  function viewOfVillage(fire) {
    const from = viewFrom(), first = Math.atan2(from.z, from.x), cx = fire.x + 1.5, cy = fire.y + 1.5;
    let best = null;
    for (let k = 0; k < 16; k++) {
      const turn = (k * Math.PI) / 8, dx = Math.cos(first + turn), dy = Math.sin(first + turn);
      let hidden = Math.min(k, 16 - k) * 0.4;
      for (let y = Math.max(0, fire.y - 14); y < Math.min(world.size, fire.y + 17); y++) for (let x = Math.max(0, fire.x - 14); x < Math.min(world.size, fire.x + 17); x++) {
        if (!world.cells[y * world.size + x].tree) continue;
        const ahead = (x + 0.5 - cx) * dx + (y + 0.5 - cy) * dy, aside = Math.abs((y + 0.5 - cy) * dx - (x + 0.5 - cx) * dy);
        if (ahead > 1 && ahead < 14 && aside < 7) hidden += 1.5 - ahead / 14;
      }
      if (!best || hidden < best.hidden) best = { hidden, dx, dy };
    }
    return new THREE.Vector3(best.dx, 1.12, best.dy);
  }

  function resetView() {
    following = false;
    const { x, y, radius } = landBounds(world);
    // Step back to fit the slab. Narrow phones crop its corners slightly so it stays readable.
    // In levels, leave room beside the land for the squares that can be added.
    const fit = (radius + roomBeside(world.levels)) * 2.62;
    const distance = Math.min(controls.maxDistance * 0.94, fit * Math.max(1, 1.65 / camera.aspect));
    controls.target.set(x - world.size / 2, 0, y - world.size / 2);
    camera.position.copy(viewFrom()).normalize().multiplyScalar(distance).add(controls.target);
    // A village is looked at from close by.
    const fire = world.village && homeOf(world.village);
    if (fire) {
      controls.target.set(fire.x + 1.5 - world.size / 2, 1, fire.y + 1.5 - world.size / 2);
      camera.position.copy(viewOfVillage(fire)).normalize().multiplyScalar(25 * Math.max(1, 1.3 / camera.aspect)).add(controls.target);
    }
    controls.update();
  }

  // Draws fewer dots when the device cannot keep up. Checked every few seconds. Where that does
  // not make it any faster, something else takes the time, and the picture stays sharp.
  const LEAST_DOTS = 0.76, HELPS = 0.9;
  let tried = null, noUse = false;
  const dotsNow = () => Math.min(window.devicePixelRatio, touch ? 1.75 : 2) * sharpness * DOTS[graphics.values.sharpness];
  function keepSmooth(now) {
    if (now - pace.checked < 4000) return;
    const steady = pace.checked > 0;
    pace.checked = now;
    if (graphics.quality !== 'auto' || !steady) { tried = null; return; }
    if (tried) {
      const helped = pace.average < tried.average * HELPS;
      if (!helped) { sharpness = tried.sharpness; noUse = true; resize(); }
      tried = null;
      if (!helped) return;
    }
    // Not because of a limit that the player set.
    const limit = FRAMES[graphics.values.frames];
    if (noUse || pace.average < Math.max(28, limit ? 1000 / limit + 9 : 0) || dotsNow() * 0.8 < LEAST_DOTS) return;
    tried = { average: pace.average, sharpness };
    sharpness *= 0.8;
    resize();
  }
  // Another view of the world costs something else.
  function startSharp() {
    tried = null;
    noUse = false;
    if (sharpness === 1) return;
    sharpness = 1;
    resize();
  }

  // Puts the choices from the settings to work.
  let applied = -1;
  function applyGraphics() {
    if (applied === graphics.version) return;
    applied = graphics.version;
    const { shadows, reflections } = graphics.values;
    if (graphics.quality !== 'auto') sharpness = 1;
    sun.castShadow = shadows > 0;
    const across = Math.min(SHADOW_SIZES[shadows] || 1024, touch && graphics.quality === 'auto' ? 1024 : 2048);
    if (sun.shadow.mapSize.x !== across) {
      sun.shadow.mapSize.setScalar(across);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    if (!reflections) water.plainly();
    resize();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(dotsNow());
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    slide.shown = slide.covered / 2 + 0.5;
  }

  // Slides the land up when a card covers the bottom of the screen.
  function uncover() {
    const target = menu || walking ? 0 : slide.covered / 2;
    if (slide.shown === target) return;
    slide.shown = Math.abs(target - slide.shown) > 1 && !calm.matches ? slide.shown + (target - slide.shown) * 0.2 : target;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (slide.shown) camera.setViewOffset(w, h, 0, slide.shown, w, h);
    else camera.clearViewOffset();
  }

  // How far the night has come, and how much of the moon is lit, both from 0 to 1.
  const nightAt = (hour) => Math.max(THREE.MathUtils.smoothstep(hour, 18.8, 20.6), 1 - THREE.MathUtils.smoothstep(hour, 4.8, 6.6));
  const moonAt = (day) => 0.5 + 0.5 * Math.cos((day / MOON_DAYS) * Math.PI * 2);
  const warm = new THREE.Color('#ffd08a');
  function light(hour) {
    const i = SKY.findIndex((k) => k.hour > hour);
    const a = SKY[i - 1], b = SKY[i];
    // Eased, so that the light never changes pace suddenly.
    const t = THREE.MathUtils.smoothstep(hour, a.hour, b.hour);
    scene.background.lerpColors(a.sky, b.sky, t);
    sun.color.lerpColors(a.sun, b.sun, t);
    sun.intensity = a.power + (b.power - a.power) * t;
    ambient.intensity = a.ambient + (b.ambient - a.ambient) * t;
    ambient.color.lerpColors(a.above, b.above, t);
    ambient.groundColor.lerpColors(a.below, b.below, t);
    const night = nightAt(hour), full = moonAt(world.clock.day + hour / 24);
    ambient.intensity *= 1 - night * (1 - full) * (1 - MOONLESS.ambient);
    if (hour < DAWN || hour >= DUSK) sun.intensity *= MOONLESS.power + (1 - MOONLESS.power) * full;
    // By day the sun crosses the sky, and by night the moon does.
    const change = Math.min(Math.abs(hour - DAWN), Math.abs(hour - DUSK));
    const dim = THREE.MathUtils.smoothstep(change, 0, HANDOVER);
    ambient.intensity += sun.intensity * (1 - dim) * 0.3;
    sun.intensity *= dim;
    if (!walking) ambient.intensity *= 1 + (FROM_ABOVE - 1) * night;
    // On the forest floor the sun looks warmer, and the shade deeper.
    if (walking) {
      sun.intensity *= 1.24;
      sun.color.lerp(warm, 0.3 * (1 - night));
      ambient.intensity *= 0.8;
    }
    applyWeather();
    const day = hour >= DAWN && hour < DUSK ? (hour - DAWN) / (DUSK - DAWN) : ((hour - DUSK + 24) % 24) / (24 - DUSK + DAWN);
    const angle = Math.PI * (0.16 + day * 0.68);
    sun.position.set(Math.cos(angle), Math.sin(angle), 0.4).multiplyScalar(sunAway).add(sun.target.position);
  }

  // Clouds, drought haze and lightning, layered over the time of day.
  function applyWeather() {
    const { type } = world.weather;
    const ease = 1 - Math.exp(-(sky.passed ?? 0) * 1.8 * pace.speed);
    sky.gloom += (gloomOf(world.weather) - sky.gloom) * ease;
    sky.haze += ((type === 'drought' ? 1 : 0) - sky.haze) * ease;
    const { background } = scene;
    // Cloud takes its brightness from the sky, so nights stay dark.
    const brightness = Math.max(background.r, background.g, background.b);
    cloud.copy(CLOUD).lerp(STORM, THREE.MathUtils.smoothstep(sky.gloom, 0.6, 0.95)).multiplyScalar(brightness * 1.25);
    background.lerp(cloud, sky.gloom * 0.8);
    cloud.copy(HAZE).multiplyScalar(brightness);
    background.lerp(cloud, sky.haze * 0.45);
    sun.intensity *= 1 - sky.gloom * 0.7;
    // Clouds spread the light, so shadows turn faint.
    sun.shadow.intensity = 1 - sky.gloom * 0.75;
    ambient.intensity *= 1 - sky.gloom * 0.15;
    const { flash } = sky;
    ambient.intensity += flash * 1.8;
    background.lerp(cloud.set('#e8eefc'), flash * 0.4);
  }

  function moveWeather(time) {
    const { weather } = world;
    const dt = Math.max(0, time - sky.last);
    sky.last = time;
    wind.update(world, dt, calm.matches);
    trees.animate(dt);
    const snowing = isSnowing(weather);
    if (!calm.matches && !blueprint && graphics.values.effects) {
      leaves.update(world, trees, dt, wind.strength, walking ? { x: eyes.x - world.size / 2, z: eyes.y - world.size / 2 } : null);
      drips.update(world, trees, dt, snowing ? 0 : wetUniforms.wetness.value);
    }
    sky.passed = dt;
    pace.speed = menu ? 1 : Math.max(1, world.speed);
    precipitation.update(weather.rain, snowing, dt, { hail: weather.type === 'hail', wind: wind.strength, detail: detail * EFFECTS[graphics.values.effects], pixel: pixelSize() });
    const ease = Math.min(1, dt * 1.5 * pace.speed);
    const falling = snowing ? 0 : weather.rain;
    wetUniforms.wetness.value += (weather.wet - wetUniforms.wetness.value) * ease;
    wetUniforms.raining.value += (falling - wetUniforms.raining.value) * ease;
    wetUniforms.rainTime.value = calm.matches ? 0 : time;
    sky.mist += (Math.max(0, (weather.rain - MIST_FROM) / (1 - MIST_FROM)) - sky.mist) * Math.min(1, dt * 0.6 * pace.speed);
    const { x, y, radius } = landBounds(world);
    middle.set(x - world.size / 2, 0, y - world.size / 2);
    sky.flash = lightning.update(dt, weather.type === 'storm' && !snowing && !blueprint, { still: calm.matches, camera, middle, radius, strike: onLightning });
  }

  // How large one dot on the screen is, one step in front of the camera.
  const pixelSize = () => 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, renderer.domElement.height);

  // Mist hides the far side of the land first, however close the camera is.
  function showMist() {
    if (menu) return;
    const { radius } = landBounds(world);
    const mist = blueprint ? 0 : Math.max(sky.mist, (sky.fog ?? 0) * 0.3) * EFFECTS[graphics.values.effects];
    // On the ground the air itself hides what is far away.
    if (walking) {
      const thick = Math.max(sky.mist, sky.fog ?? 0);
      scene.fog.near = 11 - 8 * thick;
      scene.fog.far = REACHES[graphics.values.distance] * (1 - 0.73 * thick);
      scene.fog.color.copy(scene.background).lerp(sun.color, 0.1 * (1 - sky.gloom) * Math.min(1, sun.intensity / 2.5));
      return;
    }
    if (mist < 0.02) {
      scene.fog.near = NO_FOG;
      scene.fog.far = NO_FOG + 1;
      return;
    }
    const from = camera.position.distanceTo(middle);
    scene.fog.near = Math.max(2, from - radius * 0.7);
    scene.fog.far = scene.fog.near + Math.max(18, radius * 3.6) / mist;
    scene.fog.color.copy(scene.background);
  }

  function setMenu(on) {
    menu = on;
    controls.enabled = !on;
    ambience.group.visible = on;
    scene.fog.near = on ? MENU_FOG.near : NO_FOG;
    scene.fog.far = on ? MENU_FOG.far : NO_FOG + 1;
  }

  // The last step of every frame, once light and weather are known.
  function present(progress, time) {
    const { weather } = world;
    const rain = isSnowing(weather) ? 0 : weather.rain;
    wetUniforms.wetSky.value.copy(scene.background);
    const dusky = blueprint || menu ? 0 : nightAt((world.clock.hour + progress) % 24);
    wetUniforms.lightNow.value = Math.min(1, 1 - dusky * 0.88 + (sky.flash ?? 0));
    wind.shade(wetUniforms.lightNow.value);
    pond.shade(wetUniforms.lightNow.value);
    sunWay.subVectors(sun.position, sun.target.position).normalize();
    const { fog } = air.update(world, trees, progress, { wind: wind.strength, sunWay, sun, night: dusky, gloom: sky.gloom, sky: scene.background, off: blueprint || menu, still: calm.matches, inside: walking });
    // Fog scatters the sunlight, so shadows soften.
    sun.intensity *= 1 - fog * 0.22;
    sun.shadow.intensity *= 1 - fog * 0.45;
    sky.fog = fog;
    leafUniforms.leafSun.value.copy(sunWay);
    leafUniforms.leafGlow.value.copy(sun.color).multiplyScalar(sun.intensity * 0.42 * (1 - dusky) * (1 - sky.gloom));
    if (blueprint) wetUniforms.cloudShade.value = 0;
    else {
      const hour = menu ? MENU_HOUR : (world.clock.hour + progress) % 24;
      const night = nightAt(hour);
      heavens.clouds.visible = true;
      heavens.dome.visible = !menu;
      heavens.update(world, (sky.passed ?? 0) * pace.speed, time, { camera, sun, night, gloom: sky.gloom, wind: wind.strength, sky: scene.background, flash: sky.flash, still: calm.matches, dots: renderer.getPixelRatio(), menu });
      tracks.update(world, progress, isSnowing(weather), Math.min(1, 0.25 * wetUniforms.lightNow.value + sun.intensity * 0.25));
      if (menu) tracks.mesh.visible = false;
      const dt = sky.passed ?? 0;
      contact.tread(walking ? [...herd.walkers(), { position: shift.set(eyes.x - world.size / 2, 0, eyes.y - world.size / 2), tread: eyes.drive ? 0.7 : eyes.body?.grounded ? 0.3 : 0 }, ...pressed()] : herd.walkers(), dt);
      songbirds.group.visible = !calm.matches;
      pollinators.group.visible = !calm.matches;
      crows.group.visible = !calm.matches;
      if (world.village) village.follow();
      village.update(progress, time, dt, { night, wind: wind.strength, snow: weather.snow ?? 0, still: calm.matches });
      flames.hearth = world.village && !menu ? village.fire() : null;
      flames.camp = walking ? burning : null;
      flames.animate(time, dt, calm.matches, night);
      sky.night = night;
      fireflies.update(world, dt, time, { near: walking ? shift.set(eyes.x - world.size / 2, 0, eyes.y - world.size / 2) : controls.target, night: menu ? 0 : night, wind: wind.strength, scale: 1 / pixelSize(), still: calm.matches, off: menu || (!walking && camera.position.distanceTo(controls.target) > 60) });
      if (!calm.matches) {
        pollinators.update(world, flowers, dt, { camera, target: walking ? shift.set(eyes.x - world.size / 2, 0, eyes.y - world.size / 2) : controls.target, wind: wind.strength });
        songbirds.update(world, trees, dt, time, { wind: wind.strength, night, near: controls.target });
        crows.update(world, dt, time);
        lit.copy(sun.color).multiplyScalar(sun.intensity * 0.22);
        const glow = ambient.intensity * 0.24;
        lit.r += glow; lit.g += glow; lit.b += glow;
        particles.update(world, dt, { camera, target: controls.target, wind: wind.strength, night, gloom: sky.gloom, brightness: lit, scale: 1 / pixelSize(), fires: [...flames.smoking(), ...trees.smouldering()], pollen: !menu, camp: walking ? burning : null, chimneys: world.village ? village.chimneys(weather.temperature < 8) : [] });
      }
    }
    applyGraphics();
    showMist();
    // Low water turns murky.
    const murk = Math.min(0.7, Math.max(0, -world.water.level - 0.05) * 3.5);
    river.update(renderer.domElement.height);
    // Mud and high water come and go smoothly.
    const running = settled ? Math.min(1, (sky.passed ?? 0) * 1.5 * pace.speed) : 1;
    waterUniforms.mud.value += ((menu ? 0 : mudOf(world)) - waterUniforms.mud.value) * running;
    waterUniforms.rise.value += ((menu ? 0 : THREE.MathUtils.clamp((flowOf(world) - 1) * 0.045, -0.02, 0.035)) - waterUniforms.rise.value) * running;
    water.update(world, time, { wind: wind.strength, rain, murk, light: { sun, sky: scene.background, ambient: ambient.intensity }, fishView, still: calm.matches });
    fishView.update(world, progress, time, calm.matches || blueprint);
    pond.animate(time);
    if (!settled) {
      if (walking) beyond.lookFrom(camera);
      trees.lookFrom(camera, walking, walking ? scene.fog.far + 6 : Infinity);
      settle();
      return;
    }
    const now = performance.now();
    pace.average += (Math.min(100, now - pace.last) - pace.average) * 0.05;
    pace.last = now;
    keepSmooth(now);
    pace.frame += 1;
    // Whoever turns around quickly finds the trees there already.
    if (pace.frame % 12 === 0 || (walking && (Math.abs(Math.sin((eyes.yaw - pace.yaw) / 2)) > 0.08 || Math.hypot(eyes.x - pace.x, eyes.y - pace.y) > 1.5))) {
      Object.assign(pace, { yaw: eyes.yaw, x: eyes.x, y: eyes.y });
      if (walking) beyond.lookFrom(camera);
      trees.lookFrom(camera, walking, walking ? scene.fog.far + 6 : Infinity);
      grass.lookFrom(camera.position.distanceTo(controls.target));
      flowers.lookFrom(camera.position.distanceTo(controls.target));
    }
    const { reflections } = graphics.values;
    if (reflections && pace.frame % ((pace.average > 20 ? 8 : 3) * MIRRORED[reflections]) === 0) {
      water.reflect(renderer, scene, camera, unmirrored());
    }
    // Not during reflections, which leave out some of what casts a shadow.
    sun.shadow.needsUpdate = pace.frame % (pace.average > 20 ? 3 : 2) === 0;
    renderer.render(scene, camera);
  }

  // A slow drift from side to side. On wide screens the lake sits to the right,
  // which leaves room for the menu.
  function drawMenu(progress, time) {
    herd.update(world, progress, time, camera, 1 / pixelSize());
    marker.visible = false;
    const moved = calm.matches ? 0 : time;
    const wide = Math.min(1, Math.max(0, camera.aspect - 1));
    camera.position.set(1 + Math.sin(moved * 0.07) * 2.2, 7.2 + Math.sin(moved * 0.11) * 0.35, 21);
    controls.target.set(-3.4 * wide + Math.sin(moved * 0.05) * 0.8, 4, -4);
    camera.lookAt(controls.target);
    ambience.update(moved);
    moveWeather(time);
    light(MENU_HOUR);
    scene.fog.color.copy(scene.background);
    present(progress, time);
  }

  // Tree trunks and boulders, in squares.
  function trunksNow() {
    const half = world.size / 2;
    trunks ??= [...trees.trunks(), ...rocks.userData.shades.map(([x, z, r]) => ({ x, z, r: r * 0.62 }))].map(({ x, z, ...more }) => ({ ...more, x: x + half, y: z + half })).concat(world.village ? village.blocks() : [], fineGround ? undergrowth.blocks() : []);
    return trunks;
  }

  // Swaps the plants and stones for finer ones, and lays the footpath.
  // With little detail, only the grass, the stones and the ground themselves are fine.
  let fineGround = false;
  // Plants grow neither on the footpath nor on the trails of animals.
  const bare = { at: (x, y) => Math.max(trail.at(x, y), worn.at(x, y)) };
  function comeCloser(on) {
    fineGround = on && graphics.values.detail > 0;
    if (herd) herd.closer = on;
    trail.build(world, on && !road ? rests.spots : [], footing, on ? road : null);
    trailUniforms.underfoot.value = on ? 1 : 0;
    undergrowth.group.visible = fineGround;
    grass.closer(on ? bare : null);
    rocks.userData.closer(on);
    // Dens are few, so they are always smooth from close by.
    for (const things of [pond, nests]) if (fineGround || (on && things === nests)) things.closer(eyes.x - world.size / 2, eyes.y - world.size / 2); else things.closer();
    if (fineGround) undergrowth.build(world, bare);
    trunks = null;
  }

  // The camera becomes a pair of eyes, and shadows are drawn finely around them.
  // way: the road of a safari, for those who do not go on foot.
  function setWalking(on, from, way = null) {
    walking = on;
    startSharp();
    road = on ? way : null;
    jeep.show(Boolean(road));
    beyond.group.visible = person.group.visible = rests.group.visible = on;
    if (on) rests.build(world, trunksNow());
    comeCloser(on);
    canoes.group.visible = camp.group.visible = on && !way;
    burning = wake = null;
    if (on && !way) {
      moored = mooringsOf(world, { depth: depthOf, trunks: trunksNow() });
      canoes.begin(moored);
      camp.begin();
    } else moored = [];
    clearUniforms.clearWide.value = 0;
    Object.assign(behind, { far: 0, print: null });
    controls.enabled = !on;
    camera.fov = on ? 62 : 32;
    camera.near = on ? 0.08 : 1;
    if (on) {
      beyond.build(world, landBounds(world), waterUniforms.waterHeight.value, terrain, trees.plantAround);
      Object.assign(sun.shadow.camera, { left: -SHARP, right: SHARP, top: SHARP, bottom: -SHARP });
      sun.shadow.camera.updateProjectionMatrix();
      camera.updateProjectionMatrix();
      settled = false;
      return;
    }
    fitSun();
    camera.rotation.set(0, 0, 0);
    resetView();
    if (from) {
      // Back above the place where the walk ended.
      controls.target.set(from.x - world.size / 2, 0, from.y - world.size / 2);
      camera.position.copy(viewFrom()).normalize().multiplyScalar(26).add(controls.target);
      controls.update();
    }
  }

  // What is too small, or too close to the water, to be seen in it.
  const unmirrored = () => [canoes.lids, ...herd.specks(), fishView.group, undergrowth.group, pond.group, grass.group, flowers.group, pollinators.group, mushrooms.group, precipitation.group, tracks.glow, tracks.mesh, heavens.dome, lightning.mesh, wind.group, edges.group, leaves.mesh, drips.points, particles.points, songbirds.group, crows.group, flames.group, village.villagers.group, air.group, brush, marker, heatmap.mesh];

  // Before the first picture of the game, of a walk or of a ride, every shader is made ready,
  // while the start screen or a curtain is in front. Browsers can prepare many at once, but only
  // when they are asked to beforehand.
  let settled = false, preparing = false;
  // Of all, or of a few, things: what their reflections need.
  function mirrored(things = scene.children) {
    if (!graphics.values.reflections) return null;
    const left = new Set([water.group, ...unmirrored()]);
    return { target: water.mirror, things: things.filter((thing) => !left.has(thing)), without: [...left] };
  }
  // The maps of Blueprint Mode show the land through faint woods and rocks, which have shaders of
  // their own. They are made behind the start screen, so that the first map opens at once.
  async function settleMaps() {
    const things = [trees.group, rocks, heatmap.mesh];
    fadeScenery(true);
    try { await prepareShaders(renderer, scene, camera, mirrored([trees.group, rocks]), things); } finally { fadeScenery(false); }
  }
  async function settle() {
    preparing = true;
    try {
      await prepareShaders(renderer, scene, camera, mirrored());
      if (menu) await settleMaps();
    } catch (error) { console.error('Could not prepare the picture', error); }
    preparing = false;
    settled = true;
    // The first picture has everything in it, reflections and shadows too. Nobody sees how long it
    // takes. What came before says nothing about how fast this can be drawn.
    Object.assign(pace, { frame: -1, last: performance.now(), checked: performance.now() + 5000, average: 16 });
  }

  const ahead = new THREE.Vector3(), spotAt = new THREE.Vector3();
  function seeThroughEyes() {
    const half = world.size / 2;
    if (eyes.drive) driveOn(half);
    // At the wheel the view goes up and down with the jeep.
    const tilt = eyes.drive?.own && eyes.away < 0.05 && !calm.matches ? eyes.tilt - jeep.tilt.pitch * 0.75 * Math.cos(eyes.yaw - eyes.drive.yaw) : eyes.tilt, flat = Math.cos(tilt);
    ahead.set(Math.sin(eyes.yaw) * flat, Math.sin(tilt), -Math.cos(eyes.yaw) * flat);
    camera.position.set(eyes.x - half, eyes.h, eyes.y - half);
    const sits = eyes.drive?.own ? EYES_AT_WHEEL : EYES_IN_JEEP;
    if (eyes.drive && eyes.away < 0.05) camera.position.copy(jeep.at(sits));
    else if (eyes.drive) camera.position.lerpVectors(jeep.at(sits), camera.position, Math.min(1, eyes.away / 3));
    // Over the knees of whoever paddles, not out of their collar.
    if (eyes.outing?.rows && eyes.away < 0.75) { const { yaw } = eyes.outing.rows.boat, more = 0.2 * (1 - eyes.away / 0.75); camera.position.x += Math.sin(yaw) * more; camera.position.z -= Math.cos(yaw) * more; camera.position.y += more * 0.3; }
    stepBack(half);
    controls.target.copy(camera.position).addScaledVector(ahead, 5);
    camera.lookAt(controls.target);
    // Whoever sits in the jeep leans with it.
    if (eyes.drive && eyes.away < 0.05 && !calm.matches) camera.rotateZ(jeep.tilt.roll * -0.35 * Math.cos(eyes.yaw - eyes.drive.yaw));
    zoomIn(eyes.shot);
    showPerson(half);
    if (fineGround) {
      undergrowth.follow(eyes.x, eyes.y);
      pond.closer(eyes.x - half, eyes.y - half);
    }
    nests.closer(eyes.x - half, eyes.y - half);
    // Moves in steps, so that shadows do not shimmer.
    sun.target.position.set(Math.round(camera.position.x / 2) * 2, 0, Math.round(camera.position.z / 2) * 2);
    sun.target.updateMatrixWorld();
  }

  // Moves the jeep, with dust, mud or water behind its wheels.
  function driveOn(half) {
    const dt = sky.passed ?? 0, { weather } = world, hour = (world.clock.hour + 0.5) % 24, dark = Math.max(THREE.MathUtils.smoothstep(hour, 18.2, 20.2), 1 - THREE.MathUtils.smoothstep(hour, 5, 6.8));
    const muddy = weather.wet > 0.3 && !(weather.snow > 0.3), wheels = jeep.update(eyes.drive, dt, { half, footing, night: dark, wet: muddy, look: eyes.drive.gaze ?? eyes.yaw, own: eyes.drive.own, inside: eyes.away < 0.75 });
    thrown += eyes.drive.far;
    if (thrown < 0.32 || calm.matches) return;
    thrown = 0;
    for (const { x, y } of wheels) {
      const place = footing(x, y);
      if (!place) continue;
      if (place.deep > 0.025) { particles.spray(x - half, place.h + place.deep, y - half, eyes.drive.speed); if (place.deep > 0.1) water.ripple(x - half, y - half, 0.5); }
      else if (muddy) { if (eyes.drive.speed > 0.8) particles.mud(x - half, place.h, y - half, eyes.drive.speed); } else if (eyes.drive.speed > 0.7) particles.kick(world, x, y, shift.set(x - half, place.h, y - half), eyes.drive.speed);
    }
  }

  // For the one frame of a photo, the lens turns to its subject and zooms in on it.
  let zoomed = false;
  function zoomIn(sight) {
    const lens = eyes.lens ?? 62;
    if (!sight && !zoomed && camera.fov === lens) return;
    zoomed = Boolean(sight);
    camera.fov = lens;
    if (sight) {
      if (sight.type === 'trees') {
        // Far enough back for the whole crown.
        shift.copy(camera.position).sub(sight.point).setY(0).normalize().multiplyScalar(8);
        camera.position.set(sight.point.x + shift.x, Math.max(sight.point.y - 0.2, camera.position.y), sight.point.z + shift.z);
      }
      camera.lookAt(sight.point);
      camera.fov = Math.min(62, Math.max(5, (Math.atan(sight.span / 2 / Math.max(0.3, camera.position.distanceTo(sight.point))) * 360) / Math.PI));
    }
    camera.updateProjectionMatrix();
  }

  // Whether a place is inside the walls of the tent, or right beside them.
  function inTent({ x, y, z }, half) {
    const tent = eyes.outing?.camp.tent;
    if (!tent || tent.shut || y > tent.h + 1.45) return false;
    const dx = x + half - tent.x, dy = z + half - tent.y, sin = Math.sin(tent.yaw), cos = Math.cos(tent.yaw);
    return Math.abs(dx * sin - dy * cos) < 1.25 && Math.abs(dx * cos + dy * sin) < 1.05 - 0.6 * Math.max(0, y - tent.h);
  }

  // From behind, the camera looks over the right shoulder, and comes closer where a hill or a boulder is in the way.
  function stepBack(half) {
    const dt = sky.passed ?? 0, { away } = eyes, over = Math.min(1, away / 2);
    if (away < 0.05) { behind.far = 0; return; }
    const water = waterUniforms.waterHeight.value;
    // Behind a jeep it stays in the middle, and higher.
    const beside = eyes.drive || eyes.outing?.rows || eyes.outing?.camp.tent?.shut ? 0 : 0.34 * over;
    camera.position.x += Math.cos(eyes.yaw) * beside;
    camera.position.z += Math.sin(eyes.yaw) * beside;
    camera.position.y += (eyes.drive ? 0.45 : eyes.outing?.rows ? 0.4 : 0.16) * over;
    const edge = world.size - 0.01, boulders = rocks.userData.shades;
    let free = away;
    for (let t = 0.3; t <= away + 0.2; t += 0.15) {
      shift.copy(camera.position).addScaledVector(ahead, -t);
      const ground = surfaceHeight(world, Math.max(0, Math.min(edge, shift.x + half)), Math.max(0, Math.min(edge, shift.z + half)));
      if (shift.y < Math.max(ground + 0.22, water + 0.12) || inTent(shift, half) || boulders.some(([x, z, r]) => shift.y < ground + r * 1.3 && Math.hypot(x - shift.x, z - shift.z) < r * 0.85)) { free = Math.max(0.2, t - 0.2); break; }
    }
    behind.far = free < behind.far ? Math.max(free, behind.far - dt * 14) : behind.far + (free - behind.far) * (1 - Math.exp(-dt * 5));
    camera.position.addScaledVector(ahead, -behind.far);
  }

  function showPerson(half) {
    const { body } = eyes;
    if (!body) return;
    const x = eyes.x - half, z = eyes.y - half, seen = behind.far > 0.75 && !eyes.shot;
    // At the wheel, they are drawn with the jeep.
    // Nor on foot while they paddle, or sleep in their tent.
    const { outing } = eyes;
    person.group.visible = !eyes.drive?.own && !outing?.rows && !outing?.camp.tent?.shut;
    person.update({ ...body, night: sky.night ?? 0, x, z, yaw: eyes.yaw, tilt: eyes.tilt, seat: eyes.drive ? jeep.seat : null }, sky.passed ?? 0);
    person.show(seen);
    if (outing && !eyes.drive) showOuting(half, seen, outing);
    camera.updateMatrixWorld();
    clearUniforms.clearTo.value.set(x, body.h + 0.85, z).applyMatrix4(camera.matrixWorldInverse);
    clearUniforms.clearWide.value = seen ? (eyes.drive ? 2.1 : 0.95) : 0;
    // No branch in the face of someone in an open car.
    if (eyes.drive && !seen) { clearUniforms.clearTo.value.set(0, 0, -2.6); clearUniforms.clearWide.value = 0.9; }
    // Leaves in front of the subject of a photo make way as well.
    if (eyes.shot) {
      const { point, span, type } = eyes.shot, tree = type === 'trees';
      clearUniforms.clearTo.value.copy(point).applyMatrix4(camera.matrixWorldInverse);
      if (tree) clearUniforms.clearTo.value.z += 3;
      clearUniforms.clearWide.value = Math.max(0.5, span * (tree ? 0.6 : 1));
    }
    const { print } = behind;
    if (!eyes.drive && body.grounded && !body.wet && (!print || Math.hypot(print.x - x, print.z - z) > PRINTS.person.step)) {
      if (print && tracks.marks(world, eyes.x, eyes.y)) tracks.add(world, 'person', eyes.x, eyes.y, body.h, Math.PI - body.facing);
      if (print && body.running && !calm.matches) particles.kick(world, eyes.x, eyes.y, shift.set(x, body.h, z));
      behind.print = { x, z };
    }
    if (!eyes.drive) stepInWater(x, z, body);
  }

  // The canoes, the fire and the tent. outing: { rows, camp, lit }, as walk.js has them.
  function showOuting(half, seen, { rows, camp: stands, lit }) {
    const dt = sky.passed ?? 0, night = sky.night ?? 0, level = waterUniforms.waterHeight.value;
    canoes.update(dt, sky.last, { half, level, depth: depthOf, rows, lit, night, wind: world.water.frozen ? -0.5 : wind.strength, look: eyes.yaw, tilt: eyes.tilt, seen });
    burning = camp.update(dt, sky.last, { half, camp: stands, night, wind: shift.set(WIND_DIRECTION.x * wind.strength * 0.5, 0, WIND_DIRECTION.y * wind.strength * 0.5), still: calm.matches });
    if (!rows || calm.matches) return;
    const { boat } = rows, ahead = [Math.sin(boat.yaw), -Math.cos(boat.yaw)], right = [-ahead[1], ahead[0]];
    const at = (along, side) => [boat.x - half + ahead[0] * along + right[0] * side, boat.y - half + ahead[1] * along + right[1] * side];
    // Where the blade goes in, and the waves from the bow.
    if (rows.dips) { const [x, z] = at(0.1, rows.side * 0.47); water.ripple(x, z, 0.8); particles.spray(x, level, z, 0.12); }
    if (!wake || Math.hypot(wake.x - boat.x, wake.y - boat.y) > 0.55) {
      wake = { x: boat.x, y: boat.y };
      stroke += 1;
      if (rows.speed > 0.35) water.ripple(...at(1.15, stroke % 2 ? 0.1 : -0.1), Math.min(0.7, rows.speed * 0.42));
    }
  }
  // Grass that lies flat under all this.
  function pressed() {
    const { outing } = eyes, half = world.size / 2, list = [];
    if (!outing || eyes.drive) return list;
    const { fire, tent } = outing.camp;
    if (tent) for (const { x, y } of tentBlocks(tent)) list.push({ position: { x: x - half, z: y - half }, tread: 0.95 });
    if (fire) list.push({ position: { x: fire.x - half, z: fire.y - half }, tread: 1.05 });
    if (fire?.log) list.push({ position: { x: fire.log.x - half, z: fire.log.y - half }, tread: 0.6 });
    for (const boat of moored) list.push({ position: { x: boat.x - half - Math.sin(boat.yaw) * 0.8, z: boat.y - half + Math.cos(boat.yaw) * 0.8 }, tread: 0.5 });
    return list;
  }

  // Rings and drops around the feet of someone who walks through puddles or shallow water.
  let wetFoot = null, nextRing = 0;
  function stepInWater(x, z, body) {
    const rings = wetUniforms.steps.value;
    for (const ring of rings) ring.z = Math.min(9, ring.z + (sky.passed ?? 0));
    if (calm.matches || !(body.grounded || body.swims) || eyes.outing?.rows || (wetFoot && Math.hypot(wetFoot.x - x, wetFoot.z - z) < 0.38)) return;
    if (wetFoot && body.speed > 0.2) {
      if (body.swims) { water.ripple(x + Math.sin(body.facing) * 0.25, z - Math.cos(body.facing) * 0.25, 0.75); if (body.running) particles.spray(x, waterUniforms.waterHeight.value, z, 0.4); }
      else if (body.wet) water.ripple(x, z, 0.45);
      else if (cellAt(world, Math.floor(eyes.x), Math.floor(eyes.y))?.puddle > RAIN.puddle) {
        rings[nextRing].set(x, z, 0);
        nextRing = (nextRing + 1) % rings.length;
        particles.spray(x, body.h, z, body.running ? 1.6 : 0.25);
      }
    }
    wetFoot = { x, z };
  }

  // The height of the ground at a place, and how deep the water over it is. Null beyond the land.
  function footing(x, y) {
    const at = [Math.floor(x), Math.floor(y)], cell = cellAt(world, ...at);
    if (!cell) return null;
    // The deck of a bridge carries whoever is on it.
    if (cell.built === BUILT.bridge) return { h: village.heightAt(x, y), deep: 0 };
    const ground = surfaceHeight(world, x, y), level = cell.river ?? waterUniforms.waterHeight.value;
    if (!isWet(world, cell) && !(cell.river !== undefined)) return { h: ground, deep: 0 };
    if (world.water.frozen && isIce(world, ...at)) return { h: Math.max(ground, level), deep: 0 };
    return { h: ground, deep: Math.max(0, level - ground) };
  }

  // How deep a lake is at a place, or would be without its ice. Below 0 on land, and null beyond it.
  function depthOf(x, y) {
    const cell = cellAt(world, Math.floor(x), Math.floor(y)), level = waterUniforms.waterHeight.value;
    if (!cell) return null;
    return isRiver(cell) && Math.abs(cell.river - level) > 0.08 ? -1 : level - surfaceHeight(world, x, y);
  }

  // Whether a trunk or a rise in the land hides a place from the eyes.
  function isHidden(to) {
    const half = world.size / 2, far = camera.position.distanceTo(to);
    for (let t = 0.5; t < far - 0.5; t += 0.5) {
      shift.copy(camera.position).lerp(to, t / far);
      const x = shift.x + half, y = shift.z + half;
      if (cellAt(world, Math.floor(x), Math.floor(y)) && surfaceHeight(world, x, y) > shift.y) return true;
    }
    return trunksNow().some((trunk) => {
      const from = camera.position.x + half, down = camera.position.z + half;
      const ax = trunk.x - from, ay = trunk.y - down, bx = to.x + half - from, by = to.z + half - down, along = (ax * bx + ay * by) / (bx * bx + by * by);
      return along > 0.01 && along < 0.97 && Math.hypot(ax - bx * along, ay - by * along) < trunk.r;
    });
  }

  // What the middle of the view rests on: an animal first of all, then an insect, a flower or
  // a tree. point is where it is and span about how large, for a picture of it.
  function sightAhead(reach) {
    const sight = whatIsAhead(reach);
    return sight?.point ? measured(sight) : sight;
  }
  function measured(sight) {
    // How far from the middle it is, and how much of the height of the picture it fills.
    projected.copy(sight.point).sub(camera.position);
    const far = projected.length(), half = Math.tan((camera.fov * Math.PI) / 360);
    return { ...sight, far, off: projected.angleTo(ahead) / half, share: sight.span / (2 * far * half) };
  }
  function whatIsAhead(reach) {
    const lens = camera.fov / 62, id = animalAhead(reach, lens);
    if (id) {
      const animal = world.organisms.find((o) => o.id === id), point = herd.positionOf(id).clone(), { high, long } = herd.bodyOf(animal.speciesId);
      point.y += high / 2;
      return { type: 'animals', kind: animal.speciesId, id, point, span: Math.max(high * 1.9, long * 1.15) };
    }
    const half = world.size / 2, most = Math.min(26, 6 / lens) + behind.far;
    const closest = (list, spread, placeOf) => {
      let found = null, best = spread * lens;
      for (const one of list) {
        placeOf(one, spotAt);
        const far = projected.copy(spotAt).sub(camera.position).length();
        if (far > most) continue;
        const off = projected.angleTo(ahead) - (0.04 / far) * lens;
        if (off < best) { best = off; found = one; }
      }
      const point = found && placeOf(found, new THREE.Vector3());
      return point && !isHidden(point) && { one: found, point };
    };
    const insect = pollinators.group.visible && closest(pollinators.all, 0.06, (one, to) => to.set(one.x, one.y, one.z));
    if (insect) return { type: 'insects', kind: insect.one.kind, point: insect.point, span: 0.55 };
    const x = camera.position.x + half, y = camera.position.z + half;
    const flower = closest(flowers.open.filter((spot) => Math.abs(spot.x - x) < most && Math.abs(spot.y - y) < most), 0.05, (spot, to) => to.set(spot.x - half, spot.h + 0.25 * spot.tall, spot.y - half));
    if (flower) return { type: 'flowers', kind: flower.one.kind, point: flower.point, span: 0.75 };
    // Along the ground, the first trunk that is in the way.
    const flat = Math.hypot(ahead.x, ahead.z);
    let tree = null, near = Math.min(16, reach) + behind.far;
    for (const trunk of flat > 0.15 ? trunksNow() : []) {
      if (!trunk.tree || trunk.tree.dead) continue;
      const dx = trunk.x - x, dy = trunk.y - y, along = (dx * ahead.x + dy * ahead.z) / flat, aside = Math.abs(dx * ahead.z - dy * ahead.x) / flat;
      const height = camera.position.y + (ahead.y / flat) * along;
      if (along > 0.4 && along < near && aside < trunk.r + 0.2 + along * 0.03 && height > trunk.h - 0.2 && height < trunk.h + 5) { near = along; tree = trunk; }
    }
    return tree && { type: 'trees', kind: tree.tree.kind, point: new THREE.Vector3(tree.x - half, tree.h + 1.9, tree.y - half), span: 5.5 };
  }

  // Where a place in the world is on the screen, in dots, and whether it lies ahead at all.
  function onScreen(x, y, h) {
    projected.set(x - world.size / 2, h ?? surfaceHeight(world, x, y) + 0.6, y - world.size / 2);
    const ahead = shift.copy(projected).applyMatrix4(camera.matrixWorldInverse).z < 0;
    projected.project(camera);
    const { clientWidth: w, clientHeight: high } = canvas;
    return { x: ((ahead ? projected.x : -projected.x) + 1) / 2 * w, y: (1 - (ahead ? projected.y : -projected.y)) / 2 * high, ahead };
  }

  // An animal that is in plain view, though nobody points at it: the one nearest to the middle.
  function inView(reach) {
    const wide = Math.tan((camera.fov * Math.PI) / 360);
    let found = null, best = 0.72;
    for (const animal of world.organisms) {
      const position = animal.alive && !isInside(world, animal) && herd.positionOf(animal.id);
      if (!position) continue;
      const far = camera.position.distanceTo(position);
      const { high, long } = herd.bodyOf(animal.speciesId);
      // Too small to make out, or too far.
      if (far > reach + behind.far || Math.max(high, long) / (far * wide) < 0.035) continue;
      projected.copy(position).setY(position.y + high / 2).project(camera);
      if (projected.z > 1 || Math.abs(projected.x) > 0.86 || Math.abs(projected.y) > 0.62) continue;
      const off = Math.hypot(projected.x, projected.y);
      if (off < best && !isHidden(spotAt.copy(position).setY(position.y + 0.4))) { best = off; found = animal; }
    }
    if (!found) return null;
    const point = herd.positionOf(found.id).clone(), { high, long } = herd.bodyOf(found.speciesId);
    point.y += high / 2;
    return measured({ type: 'animals', kind: found.speciesId, id: found.id, point, span: Math.max(high * 1.9, long * 1.15) });
  }

  // The animal in sight that is closest to the middle of the view.
  function animalAhead(reach, lens = 1) {
    let found = null, best = 0.12 * lens;
    for (const animal of world.organisms) {
      const { id } = animal, position = animal.alive && herd.positionOf(id);
      if (!position || isInside(world, animal)) continue;
      projected.copy(position).sub(camera.position);
      projected.y += 0.4;
      const far = projected.length();
      if (far > reach + behind.far) continue;
      const off = projected.angleTo(ahead) - Math.min(0.2 * lens, 0.35 / Math.max(0.5, far));
      if (off < best && !isHidden(spotAt.copy(position).setY(position.y + 0.4))) { best = off; found = id; }
    }
    return found;
  }

  function draw(progress, time, selectedId) {
    refreshGround();
    if (preparing) return undefined;
    uncover();
    if (menu) return drawMenu(progress, time);
    herd.car = walking ? eyes.drive : null;
    herd.person = walking && !eyes.drive ? { x: eyes.x, y: eyes.y } : null;
    herd.things = walking && !eyes.drive && eyes.outing?.camp.tent ? tentBlocks(eyes.outing.camp.tent) : [];
    herd.update(world, progress, time, camera, 1 / pixelSize());
    const spot = herd.positionOf(selectedId) ?? fishView.positionOf(selectedId) ?? village.villagers.positionOf(selectedId);
    marker.visible = !!spot;
    if (spot) marker.position.set(spot.x, spot.y + (herd.markerHeight(selectedId) || fishView.markerHeight(selectedId) || 1.8), spot.z);
    if (following && spot && !walking) {
      shift.copy(spot).sub(controls.target).multiplyScalar(0.1);
      controls.target.add(shift);
      camera.position.add(shift);
    }
    if (walking) seeThroughEyes();
    else holdOverLand();
    edges.update(performance.now() / 1000, calm.matches);
    moveWeather(time);
    light(blueprint ? BLUEPRINT_HOUR : (world.clock.hour + progress) % 24);
    if (blueprint) scene.background.set(BLUEPRINT_SKY);
    present(progress, time);
    return undefined;
  }

  function holdOverLand() {
    const reach = world.size / 2;
    const { target } = controls;
    shift.copy(target);
    target.set(THREE.MathUtils.clamp(target.x, -reach, reach), THREE.MathUtils.clamp(target.y, 0, 5), THREE.MathUtils.clamp(target.z, -reach, reach));
    camera.position.add(shift.subVectors(target, shift));
    controls.update();
  }

  // Finds the animal drawn closest to a point on the canvas, within reach.
  function pick(clientX, clientY, reach = touch ? 28 : 16) {
    const box = canvas.getBoundingClientRect();
    let found = null, nearest = 1;
    // Close animals are large on the screen, so there is more of them to hit.
    const tall = camera.projectionMatrix.elements[5] * box.height / 2 * 0.45;
    for (const [id, { position }] of [...herd.entries(), ...fishView.entries(), ...village.villagers.entries()]) {
      projected.copy(position);
      projected.y += 0.25;
      const room = Math.max(reach, tall / projected.distanceTo(camera.position));
      projected.project(camera);
      if (Math.abs(projected.z) > 1) continue;
      const dx = box.left + (projected.x + 1) / 2 * box.width - clientX;
      const dy = box.top + (1 - projected.y) / 2 * box.height - clientY;
      const d = Math.hypot(dx, dy) / room;
      if (d < nearest) { nearest = d; found = id; }
    }
    return found;
  }

  // Finds the map cell under a point on the canvas. With includeScenery, pointing
  // at a tree or rock means the cell it stands on rather than the land behind it.
  function pickCell(clientX, clientY, includeScenery = false) {
    // Removing things needs to know exactly what is still standing.
    if (groundChanged && includeScenery) buildGround();
    else refreshGround();
    const box = canvas.getBoundingClientRect();
    pointer.set((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const targets = [terrain.surface, water.surface, ...(includeScenery ? [rocks, trees.group] : [])];
    const [hit] = raycaster.intersectObjects(targets, true);
    if (!hit) return null;
    const { cells } = hit.object.userData;
    if (cells) return cells[hit.instanceId];
    const limit = (v) => Math.min(world.size - 1, Math.max(0, Math.floor(v + world.size / 2)));
    const cell = { x: limit(hit.point.x), y: limit(hit.point.z) };
    return cellAt(world, cell.x, cell.y) ? cell : null;
  }

  // The building under a point on the canvas, or null: the first whose walls and roof are met.
  const block = new THREE.Box3(), met = new THREE.Vector3();
  function pickBuilding(clientX, clientY) {
    if (!world.village) return null;
    const box = canvas.getBoundingClientRect(), half = world.size / 2;
    pointer.set((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    let found = null, nearest = Infinity;
    for (const b of world.village.buildings) {
      const low = surfaceHeight(world, b.x + b.w / 2, b.y + b.d / 2), high = low + (village.markerHeight(b) - 0.5) * (b.w > 3 && b.d > 3 && b.kind !== 'church' ? 0.25 : 0.8);
      block.min.set(b.x + 0.2 - half, low - 0.3, b.y + 0.2 - half);
      block.max.set(b.x + b.w - 0.2 - half, high, b.y + b.d - 0.2 - half);
      if (!raycaster.ray.intersectBox(block, met)) continue;
      const far = met.distanceTo(camera.position);
      if (far < nearest) { nearest = far; found = b; }
    }
    return found;
  }

  // Finds the glowing square under a point, unless land is in front of it.
  function pickEdge(clientX, clientY) {
    if (!edges.plates.length) return null;
    const box = canvas.getBoundingClientRect();
    pointer.set((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObjects([...edges.plates, terrain.surface], false);
    return hit?.object.userData.piece ?? null;
  }

  function hoverEdge(piece) {
    edges.hover(piece);
    canvas.style.cursor = piece === null ? '' : 'pointer';
  }

  // A round patch of light lying on the ground, brighter at its rim. Without a place
  // it is hidden.
  function showBrush(place, radius = 0) {
    brush.visible = Boolean(place);
    if (!place) return;
    const points = [], shades = [];
    const half = world.size / 2, reach = radius ? radius + 0.4 : 0.55;
    const cx = place.x + 0.5, cy = place.y + 0.5;
    const rings = [0, 0.25, 0.5, 0.75, 0.9, 0.91, 1], turns = 40;
    const spot = (ring, turn) => {
      const angle = (turn / turns) * Math.PI * 2;
      const x = cx + Math.cos(angle) * rings[ring] * reach, y = cy + Math.sin(angle) * rings[ring] * reach;
      const cell = cellAt(world, Math.floor(x), Math.floor(y));
      return cell && [x - half, Math.max(WATER_LEVEL, cell.river ?? -9, surfaceHeight(world, x, y)) + 0.06, y - half];
    };
    for (let ring = 1; ring < rings.length; ring++) {
      const shade = ring === rings.length - 1 ? 0.95 : 0.28;
      for (let turn = 0; turn < turns; turn++) {
        const [a, b, c, d] = [spot(ring - 1, turn), spot(ring - 1, turn + 1), spot(ring, turn), spot(ring, turn + 1)];
        if (!a || !b || !c || !d) continue;
        points.push(...a, ...b, ...c, ...b, ...d, ...c);
        for (let k = 0; k < 6; k++) shades.push(1, 1, 1, shade);
      }
    }
    brush.geometry.dispose();
    brush.geometry = new THREE.BufferGeometry();
    brush.geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    brush.geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 4));
  }

  // While editing, the left button belongs to the tool and the right one rotates.
  function setEditing(on) {
    controls.mouseButtons = on
      ? { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.touches = on
      ? { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE }
      : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    canvas.style.cursor = on ? 'crosshair' : '';
  }

  function setFollowing(on) {
    following = on;
    if (!on) return;
    const offset = camera.position.clone().sub(controls.target);
    if (offset.length() > 9) camera.position.copy(controls.target).add(offset.setLength(9));
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  return {
    setWorld,
    setMenu,
    setWalking,
    // Whether the first picture of a walk can be shown.
    get settled() { return settled; },
    // The road for a safari through this land, or null.
    planRide: () => planSafari(world, { footing, trunks: trunksNow() }),
    hides: (animal) => isInside(world, animal),
    look: (from) => Object.assign(eyes, from),
    footing,
    ahead: sightAhead,
    inView,
    // The same sight a moment later.
    again(sight) {
      const position = herd.positionOf(sight.id);
      if (!position) return null;
      const point = position.clone();
      point.y += herd.bodyOf(sight.kind).high / 2;
      return measured({ ...sight, point });
    },
    get lakeLevel() { return waterUniforms.waterHeight.value; },
    onScreen,
    surfaceHeight,
    trail: tracks.trail,
    trunks: trunksNow,
    // For the walk: where canoes are, and how deep the lakes are.
    get canoes() { return moored; },
    depthOf,
    inTheWay: (x, y, from) => herd?.inTheWay(x, y, from) ?? null,
    pathNear: trail.near,
    // Where the camera looks, and which way.
    get centre() { return { x: controls.target.x + world.size / 2, y: controls.target.z + world.size / 2, yaw: Math.atan2(controls.target.x - camera.position.x, camera.position.z - controls.target.z), far: camera.position.distanceTo(controls.target) }; },
    draw,
    setFollowing,
    // How much of the bottom of the screen is hidden, in dots.
    setCovered(height) { slide.covered = height; },
    resetView,
    pick,
    pickCell,
    pickEdge,
    hoverEdge,
    showEdges: (spots) => edges.show(world, spots),
    showBrush,
    setBlueprint,
    paintHeatmap,
    // The nearest bee: how far off, and on which side of someone looking along yaw.
    beeNear(x, y, yaw) {
      if (!pollinators.group.visible) return null;
      let near = null;
      for (const bug of pollinators.all) {
        const dx = bug.x + world.size / 2 - x, dy = bug.z + world.size / 2 - y, far = Math.hypot(dx, dy);
        if (INSECTS_OF[bug.kind]?.bee && far < (near?.far ?? 5)) near = { far, side: Math.sin(Math.atan2(dx, -dy) - yaw) };
      }
      return near;
    },
    // Places to sit down, which are only there during a walk.
    get rests() { return rests.spots; },
    setEditing,
    groundEdited: () => { groundChanged = true; },
    // Shows the painted zones on the ground, for as long as one is being painted.
    showZones(on) {
      if (!terrain || (!on && !zoneView.shown)) return;
      zoneView.shown = on;
      for (const steps = terrain.repaint(); !steps.next().done;);
    },
    // A new hour has begun. Animals set out on the ways they take in it.
    turn: () => { herd.turn(world); fishView.turn(world); village.turn(); },
    pickBuilding,
    // The ground that a building would take, and whether it may stand there. Null hides it.
    showSite: village.showSite,
    refreshPlants: () => { trunks = null; if (chores) again = true; else { chores = choresOf(); waits = 3; } },
  };
}
