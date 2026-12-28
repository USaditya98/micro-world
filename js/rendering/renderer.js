import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { WATER_LEVEL } from '../config.js';
import { cellAt, isIce, isWet, landBounds } from '../world/grid.js';
import { createAir } from './air.js';
import { createAmbience } from './ambience.js';
import { createBeyond } from './beyond.js';
import { createContact } from './contact.js';
import { EXPANSIONS } from '../data/levels.js';
import { createEdges } from './edges.js';
import { createFishView } from './fish.js';
import { createHeatmap } from './heatmap.js';
import { createHerd } from './herd.js';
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
import { createPerson } from './person.js';
import { createTracks, PRINTS } from './tracks.js';
import { createRiverView } from './river.js';
import { createTerrain, surfaceHeight } from './terrain.js';
import { createDrips, createFallingLeaves, createTrees, fadeTrees } from './trees.js';
import { createWaterView } from './water.js';
import { mapLand, updateLand, wetUniforms } from './wet.js';
import { waterUniforms } from './water-light.js';
import { clearUniforms, createWind } from './wind.js';

// Sky and light at key hours; values in between are blended.
const SKY = [
  { hour: 0, sky: '#16263d', sun: '#8fb0e6', power: 0.9, ambient: 0.9 },
  { hour: 5, sky: '#2b3b57', sun: '#9fb4dc', power: 0.8, ambient: 0.95 },
  { hour: 7, sky: '#f0c5a0', sun: '#ffc68f', power: 2.2, ambient: 1.3 },
  { hour: 10, sky: '#bfe0e2', sun: '#fff1d6', power: 3, ambient: 1.6 },
  { hour: 16, sky: '#c4e0da', sun: '#ffeccb', power: 3, ambient: 1.6 },
  { hour: 18.5, sky: '#eda583', sun: '#ff9e66', power: 2, ambient: 1.2 },
  { hour: 20.5, sky: '#2b3b57', sun: '#9fb4dc', power: 0.8, ambient: 0.95 },
  { hour: 24, sky: '#16263d', sun: '#8fb0e6', power: 0.9, ambient: 0.9 },
].map((k) => ({ ...k, sky: new THREE.Color(k.sky), sun: new THREE.Color(k.sun) }));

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

  let world = null, terrain = null, pond = null, grass = null, mushrooms = null, rocks = null, trees = null, herd = null;
  let groundChanged = false;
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
  scene.add(tracks.mesh);
  const lightning = createLightning();
  scene.add(lightning.mesh);
  const wind = createWind();
  scene.add(wind.group);
  const leaves = createFallingLeaves();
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
  scene.add(particles.points, songbirds.group, crows.group, flames.group);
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
  let blueprint = false;
  let menu = false;
  // Seen through the eyes of someone in the forest: where they stand and look.
  let walking = false;
  const eyes = { x: 0, y: 0, h: 0, yaw: 0, tilt: 0, away: 0, body: null };
  // Seen from behind: how far away the camera is now, and where the last footprint was.
  const person = createPerson(), behind = { far: 0, print: null };
  scene.add(person.group);
  const beyond = createBeyond();
  scene.add(beyond.group);
  let trunks = null;
  // Set while the menu shows a biome as a miniature, seen whole and from above.
  let miniature = null;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sky = { gloom: 0, haze: 0, mist: 0, last: 0, flash: 0 };
  const cloud = new THREE.Color();
  const middle = new THREE.Vector3();
  // Fewer drops on phones.
  const detail = touch ? 0.5 : 1;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function buildGround() {
    if (terrain) {
      scene.remove(terrain.group, grass.group, mushrooms.group, rocks, trees.group, pond.group);
      pond.dispose();
      trees.dispose();
      // Land geometry belongs to one build; plant shapes and materials are shared.
      terrain.group.traverse((o) => o.geometry?.dispose());
      for (const mesh of [grass.group, ...mushrooms.group.children, ...rocks.children]) mesh.dispose();
    }
    terrain = createTerrain(world);
    grass = createGrass(world);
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
    scene.add(terrain.group, grass.group, mushrooms.group, rocks, trees.group, pond.group);
    tintPlants(world);
    heatmap.clear();
    showDetails();
    trunks = null;
    groundChanged = false;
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

  function refreshGround() {
    if (groundChanged && performance.now() - builtAt >= REBUILD_MS) buildGround();
  }

  // Small plants and weather would hide the colours of Blueprint Mode.
  function showDetails() {
    for (const o of [grass.group, mushrooms.group, pond.group, precipitation.group, wind.group, leaves.mesh, drips.points, particles.points, songbirds.group, crows.group, flames.group, air.group, heavens.clouds, heavens.dome, tracks.mesh]) o.visible = !blueprint;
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
    buildGround();
    if (herd) {
      scene.remove(herd.group);
      for (const mesh of herd.group.children) { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
    }
    herd = createHerd(world, tracks, { onRun: (...at) => { if (!calm.matches && !blueprint) particles.kick(...at); } });
    tracks.clear();
    heavens.reset();
    scene.add(herd.group);
    fishView.setWorld(world);
    leaves.clear();
    drips.clear();
    particles.clear();
    songbirds.reset();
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
    sky.haze = world.weather.type === 'drought' ? 1 : 0;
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

  function resetView() {
    following = false;
    const { x, y, radius } = landBounds(world);
    // Step back to fit the slab. Narrow phones crop its corners slightly so it stays readable.
    // In levels, leave room beside the land for the squares that can be added.
    const fit = (radius + roomBeside(world.levels)) * 2.62;
    const distance = Math.min(controls.maxDistance * 0.94, fit * Math.max(1, 1.65 / camera.aspect));
    controls.target.set(x - world.size / 2, 0, y - world.size / 2);
    camera.position.copy(viewFrom()).normalize().multiplyScalar(distance).add(controls.target);
    controls.update();
  }

  // Draws fewer dots when the device cannot keep up. Checked every few seconds, and
  // never undone, so the picture does not keep changing.
  function keepSmooth(now) {
    if (now - pace.checked < 4000) return;
    const steady = pace.checked > 0;
    pace.checked = now;
    if (!steady || pace.average < 28 || sharpness < 0.6) return;
    sharpness *= 0.8;
    resize();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.75 : 2) * sharpness);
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

  function light(hour) {
    const i = SKY.findIndex((k) => k.hour > hour);
    const a = SKY[i - 1], b = SKY[i];
    // Eased, so that the light never changes pace suddenly.
    const t = THREE.MathUtils.smoothstep(hour, a.hour, b.hour);
    scene.background.lerpColors(a.sky, b.sky, t);
    sun.color.lerpColors(a.sun, b.sun, t);
    sun.intensity = a.power + (b.power - a.power) * t;
    ambient.intensity = a.ambient + (b.ambient - a.ambient) * t;
    // By day the sun crosses the sky, and by night the moon does.
    const change = Math.min(Math.abs(hour - DAWN), Math.abs(hour - DUSK));
    const dim = THREE.MathUtils.smoothstep(change, 0, HANDOVER);
    ambient.intensity += sun.intensity * (1 - dim) * 0.3;
    sun.intensity *= dim;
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
    if (!calm.matches && !blueprint) {
      leaves.update(world, trees, dt, wind.strength);
      drips.update(world, trees, dt, snowing ? 0 : wetUniforms.wetness.value);
    }
    sky.passed = dt;
    pace.speed = menu ? 1 : Math.max(1, world.speed);
    precipitation.update(weather.rain, snowing, dt, { wind: wind.strength, detail, pixel: pixelSize() });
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
    const mist = blueprint ? 0 : Math.max(sky.mist, (sky.fog ?? 0) * 0.3);
    // On the ground the air itself hides what is far away.
    if (walking) {
      const thick = Math.max(sky.mist, sky.fog ?? 0);
      scene.fog.near = 14 - 11 * thick;
      scene.fog.far = 150 - 110 * thick;
      scene.fog.color.copy(scene.background);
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

  function setMenu(on, mini = null) {
    menu = on;
    miniature = mini;
    controls.enabled = !on;
    ambience.group.visible = on && !mini;
    scene.fog.near = on && !mini ? MENU_FOG.near : NO_FOG;
    scene.fog.far = on && !mini ? MENU_FOG.far : NO_FOG + 1;
  }

  // The last step of every frame, once light and weather are known.
  function present(progress, time) {
    const { weather } = world;
    const rain = isSnowing(weather) ? 0 : weather.rain;
    wetUniforms.wetSky.value.copy(scene.background);
    sunWay.subVectors(sun.position, sun.target.position).normalize();
    const nightNow = blueprint || menu ? 0 : Math.max(THREE.MathUtils.smoothstep((world.clock.hour + progress) % 24, 18.8, 20.6), 1 - THREE.MathUtils.smoothstep((world.clock.hour + progress) % 24, 4.8, 6.6));
    const { fog } = air.update(world, trees, progress, { wind: wind.strength, sunWay, sun, night: nightNow, gloom: sky.gloom, sky: scene.background, off: blueprint || menu, still: calm.matches });
    // Fog scatters the sunlight, so shadows soften.
    sun.intensity *= 1 - fog * 0.22;
    sun.shadow.intensity *= 1 - fog * 0.45;
    sky.fog = fog;
    if (blueprint) wetUniforms.cloudShade.value = 0;
    else {
      const hour = menu ? MENU_HOUR : (world.clock.hour + progress) % 24;
      const night = Math.max(THREE.MathUtils.smoothstep(hour, 18.8, 20.6), 1 - THREE.MathUtils.smoothstep(hour, 4.8, 6.6));
      heavens.clouds.visible = true;
      heavens.dome.visible = !menu;
      heavens.update(world, (sky.passed ?? 0) * pace.speed, time, { camera, sun, night, gloom: sky.gloom, wind: wind.strength, sky: scene.background, flash: sky.flash, still: calm.matches, dots: renderer.getPixelRatio(), menu });
      tracks.update(world, progress, isSnowing(weather), Math.min(1, 0.25 + sun.intensity * 0.25));
      if (menu) tracks.mesh.visible = false;
      const dt = sky.passed ?? 0;
      contact.tread(walking ? [...herd.walkers(), { position: shift.set(eyes.x - world.size / 2, 0, eyes.y - world.size / 2), tread: eyes.body?.grounded ? 0.3 : 0 }] : herd.walkers(), dt);
      songbirds.group.visible = !calm.matches;
      crows.group.visible = !calm.matches;
      flames.animate(time, dt, calm.matches, night);
      if (!calm.matches) {
        songbirds.update(world, trees, dt, time, { wind: wind.strength, night, near: controls.target });
        crows.update(world, dt, time);
        lit.copy(sun.color).multiplyScalar(sun.intensity * 0.22);
        const glow = ambient.intensity * 0.24;
        lit.r += glow; lit.g += glow; lit.b += glow;
        particles.update(world, dt, { camera, target: controls.target, wind: wind.strength, night, gloom: sky.gloom, brightness: lit, scale: 1 / pixelSize(), fires: [...flames.smoking(), ...trees.smouldering()], pollen: !menu });
      }
    }
    showMist();
    // Low water turns murky.
    const murk = Math.min(0.7, Math.max(0, -world.water.level - 0.05) * 3.5);
    river.update(renderer.domElement.height);
    water.update(world, time, { wind: wind.strength, rain, murk, light: { sun, sky: scene.background, ambient: ambient.intensity }, fishView, still: calm.matches });
    fishView.update(world, progress, time, calm.matches || blueprint);
    pond.animate(time);
    const now = performance.now();
    pace.average += (Math.min(100, now - pace.last) - pace.average) * 0.05;
    pace.last = now;
    keepSmooth(now);
    pace.frame += 1;
    if (pace.frame % 12 === 0) {
      trees.lookFrom(camera, walking);
      grass.lookFrom(camera.position.distanceTo(controls.target));
    }
    if (pace.frame % (pace.average > 20 ? 8 : 3) === 0) {
      water.reflect(renderer, scene, camera, [fishView.group, pond.group, grass.group, mushrooms.group, precipitation.group, tracks.mesh, heavens.dome, lightning.mesh, wind.group, edges.group, leaves.mesh, drips.points, particles.points, songbirds.group, crows.group, flames.group, air.group, brush, marker, heatmap.mesh]);
    }
    // Not during reflections, which leave out some of what casts a shadow.
    sun.shadow.needsUpdate = pace.frame % (pace.average > 20 ? 3 : 2) === 0;
    renderer.render(scene, camera);
  }

  // Swings slowly around the miniature, keeping the sun's glare off its water. It stands to the right of the menu, or above it on
  // upright phones.
  function circle(moved) {
    const angle = miniature.view * Math.PI * 2 + Math.sin(moved * 0.06) * 0.5, upright = camera.aspect < 1;
    const far = upright ? 72 / Math.max(0.42, camera.aspect) : Math.max(82, 134 / camera.aspect);
    camera.position.set(Math.sin(angle) * far * 0.86, far * 0.52, Math.cos(angle) * far * 0.86);
    const aside = upright ? 0 : far * 0.17;
    controls.target.set(-Math.cos(angle) * aside, upright ? -far * 0.2 : 0.5, Math.sin(angle) * aside);
    camera.position.x += controls.target.x;
    camera.position.z += controls.target.z;
    camera.lookAt(controls.target);
  }

  // A slow drift from side to side. On wide screens the lake sits to the right,
  // which leaves room for the menu.
  function drawMenu(progress, time) {
    herd.update(world, progress, time);
    marker.visible = false;
    const moved = calm.matches ? 0 : time;
    const wide = Math.min(1, Math.max(0, camera.aspect - 1));
    if (miniature) circle(moved);
    else {
    camera.position.set(1 + Math.sin(moved * 0.07) * 2.2, 7.2 + Math.sin(moved * 0.11) * 0.35, 21);
    controls.target.set(-3.4 * wide + Math.sin(moved * 0.05) * 0.8, 4, -4);
    camera.lookAt(controls.target);
    }
    ambience.update(moved);
    moveWeather(time);
    light(MENU_HOUR);
    scene.fog.color.copy(scene.background);
    present(progress, time);
  }

  // Tree trunks and boulders, in squares.
  function trunksNow() {
    const half = world.size / 2;
    trunks ??= [...trees.trunks(), ...rocks.userData.shades.map(([x, z, r]) => ({ x, z, r: r * 0.62 }))].map(({ x, z, r }) => ({ x: x + half, y: z + half, r }));
    return trunks;
  }

  // The camera becomes a pair of eyes, and shadows are drawn finely around them.
  function setWalking(on, from) {
    walking = on;
    beyond.group.visible = person.group.visible = on;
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

  const ahead = new THREE.Vector3(), spotAt = new THREE.Vector3();
  function seeThroughEyes() {
    const flat = Math.cos(eyes.tilt), half = world.size / 2;
    ahead.set(Math.sin(eyes.yaw) * flat, Math.sin(eyes.tilt), -Math.cos(eyes.yaw) * flat);
    camera.position.set(eyes.x - half, eyes.h, eyes.y - half);
    stepBack(half);
    controls.target.copy(camera.position).addScaledVector(ahead, 5);
    camera.lookAt(controls.target);
    showPerson(half);
    // Moves in steps, so that shadows do not shimmer.
    sun.target.position.set(Math.round(camera.position.x / 2) * 2, 0, Math.round(camera.position.z / 2) * 2);
    sun.target.updateMatrixWorld();
  }

  // From behind, the camera looks over the right shoulder, and comes closer where a hill or a boulder is in the way.
  function stepBack(half) {
    const dt = sky.passed ?? 0, { away } = eyes, over = Math.min(1, away / 2);
    if (away < 0.05) { behind.far = 0; return; }
    const water = waterUniforms.waterHeight.value;
    camera.position.x += Math.cos(eyes.yaw) * 0.34 * over;
    camera.position.z += Math.sin(eyes.yaw) * 0.34 * over;
    camera.position.y += 0.16 * over;
    const edge = world.size - 0.01, boulders = rocks.userData.shades;
    let free = away;
    for (let t = 0.3; t <= away + 0.2; t += 0.15) {
      shift.copy(camera.position).addScaledVector(ahead, -t);
      const ground = surfaceHeight(world, Math.max(0, Math.min(edge, shift.x + half)), Math.max(0, Math.min(edge, shift.z + half)));
      if (shift.y < Math.max(ground + 0.22, water + 0.12) || boulders.some(([x, z, r]) => shift.y < ground + r * 1.3 && Math.hypot(x - shift.x, z - shift.z) < r * 0.85)) { free = Math.max(0.2, t - 0.2); break; }
    }
    behind.far = free < behind.far ? Math.max(free, behind.far - dt * 14) : behind.far + (free - behind.far) * (1 - Math.exp(-dt * 5));
    camera.position.addScaledVector(ahead, -behind.far);
  }

  function showPerson(half) {
    const { body } = eyes;
    if (!body) return;
    const x = eyes.x - half, z = eyes.y - half, seen = behind.far > 0.75;
    person.update({ ...body, x, z, yaw: eyes.yaw, tilt: eyes.tilt }, sky.passed ?? 0);
    person.show(seen);
    camera.updateMatrixWorld();
    clearUniforms.clearTo.value.set(x, body.h + 0.85, z).applyMatrix4(camera.matrixWorldInverse);
    clearUniforms.clearWide.value = seen ? 0.95 : 0;
    const { print } = behind;
    if (body.grounded && !body.wet && (!print || Math.hypot(print.x - x, print.z - z) > PRINTS.person.step)) {
      if (print && tracks.marks(world, eyes.x, eyes.y)) tracks.add(world, 'person', eyes.x, eyes.y, body.h, Math.PI - body.facing);
      if (print && body.running && !calm.matches) particles.kick(world, eyes.x, eyes.y, shift.set(x, body.h, z));
      behind.print = { x, z };
    }
  }

  // The height of the ground at a place, and how deep the water over it is. Null beyond the land.
  function footing(x, y) {
    const at = [Math.floor(x), Math.floor(y)], cell = cellAt(world, ...at);
    if (!cell) return null;
    const ground = surfaceHeight(world, x, y), level = cell.river ?? waterUniforms.waterHeight.value;
    if (!isWet(world, cell) && !(cell.river !== undefined)) return { h: ground, deep: 0 };
    if (world.water.frozen && isIce(world, ...at)) return { h: Math.max(ground, level), deep: 0 };
    return { h: ground, deep: Math.max(0, level - ground) };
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
      return along > 0.03 && along < 0.97 && Math.hypot(ax - bx * along, ay - by * along) < trunk.r * 0.7;
    });
  }

  // The animal in sight that is closest to the middle of the view.
  function animalAhead(reach) {
    let found = null, best = 0.12;
    for (const animal of world.organisms) {
      const { id } = animal, position = animal.alive && herd.positionOf(id);
      if (!position || isInside(world, animal)) continue;
      projected.copy(position).sub(camera.position);
      projected.y += 0.4;
      const far = projected.length();
      if (far > reach + behind.far) continue;
      const off = projected.angleTo(ahead) - Math.min(0.2, 0.35 / Math.max(0.5, far));
      if (off < best && !isHidden(spotAt.copy(position).setY(position.y + 0.4))) { best = off; found = id; }
    }
    return found;
  }

  function draw(progress, time, selectedId) {
    refreshGround();
    uncover();
    if (menu) return drawMenu(progress, time);
    herd.update(world, progress, time);
    const spot = herd.positionOf(selectedId) ?? fishView.positionOf(selectedId);
    marker.visible = !!spot;
    if (spot) marker.position.set(spot.x, spot.y + (herd.markerHeight(selectedId) || fishView.markerHeight(selectedId)), spot.z);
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
    for (const [id, { position }] of [...herd.entries(), ...fishView.entries()]) {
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
    look: (from) => Object.assign(eyes, from),
    footing,
    ahead: animalAhead,
    trunks: trunksNow,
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
    setEditing,
    groundEdited: () => { groundChanged = true; },
    refreshPlants: () => { trunks = null; updateLand(world); terrain.update(); if (walking) beyond.paint(terrain); grass.update(); mushrooms.update(); pond.update(); trees.update(); showStrikes(); flames.update(world); if (world.clock.hour % 6 === 0) shadeGround(); nests.update(world); if (trees.full) groundChanged = true; tintPlants(world); },
  };
}
