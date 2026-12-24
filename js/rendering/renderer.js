import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { WATER_LEVEL } from '../config.js';
import { cellAt, landBounds } from '../world/grid.js';
import { createEdges } from './edges.js';
import { createHerd } from './herd.js';
import { isSnowing } from '../simulation/weather.js';
import { createGrass, createScenery, tintPlants } from './plants.js';
import { createPrecipitation } from './precipitation.js';
import { createTerrain } from './terrain.js';
import { createWind } from './wind.js';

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

// How much each weather hides the sun, and how hard it rains.
const GLOOM = { sunny: 0, cloudy: 0.5, rain: 0.68, storm: 0.95, drought: 0 };
const DOWNPOUR = { rain: 0.5, storm: 1 };
const HAZE = new THREE.Color('#ecd6a0');
const CLOUD = new THREE.Color('#93a0a6');
const FLASH_SECONDS = 0.45;

export function createRenderer(canvas, { onLightning }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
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
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 });
  scene.add(ambient, sun, sun.target);

  // Floats above the selected animal.
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.4, 4).rotateX(Math.PI),
    new THREE.MeshBasicMaterial({ color: '#ffd05c' }),
  );
  scene.add(marker);

  let world = null, terrain = null, grass = null, scenery = null, herd = null;
  let groundChanged = false;
  let following = false;
  const shift = new THREE.Vector3();
  const projected = new THREE.Vector3();

  // Outlines the cells the current tool would affect.
  const brush = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }),
  );
  brush.frustumCulled = false;
  scene.add(brush);
  const precipitation = createPrecipitation();
  scene.add(precipitation.group);
  const wind = createWind();
  scene.add(wind.group);
  const edges = createEdges();
  scene.add(edges.group);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sky = { gloom: 0, haze: 0, last: 0, nextFlash: 5, flash: 0 };
  const cloud = new THREE.Color();

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function buildGround() {
    if (terrain) {
      scene.remove(terrain.group, grass.group, scenery);
      // Land geometry belongs to one build; plant shapes and materials are shared.
      terrain.group.traverse((o) => o.geometry?.dispose());
      for (const mesh of [grass.group, ...scenery.children.flatMap((g) => g.children)]) mesh.dispose();
    }
    terrain = createTerrain(world);
    grass = createGrass(world);
    scenery = createScenery(world);
    scene.add(terrain.group, grass.group, scenery);
    tintPlants(world);
    groundChanged = false;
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
    herd = createHerd();
    scene.add(herd.group);
    precipitation.clear();
    wind.reset(world, calm.matches);
    sky.gloom = GLOOM[world.weather.type];
    sky.haze = world.weather.type === 'drought' ? 1 : 0;
    resetView();
  }

  // Shadows cover just the land, so they stay crisp on a small map.
  function fitSun() {
    const { x, y, radius } = landBounds(world);
    const reach = radius + 2;
    sun.target.position.set(x - world.size / 2, 0, y - world.size / 2);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    sun.shadow.camera.updateProjectionMatrix();
  }

  function resetView() {
    following = false;
    const { x, y, radius } = landBounds(world);
    // Step back to fit the slab. Narrow phones crop its corners slightly so it stays readable.
    // In levels, leave room beside the land for the squares that can be added.
    const fit = (radius + (world.levels ? 7 : 0)) * 2.62;
    const distance = Math.min(160, fit * Math.max(1, 1.65 / camera.aspect));
    controls.target.set(x - world.size / 2, 0, y - world.size / 2);
    camera.position.set(0.62, 0.62, 0.78).normalize().multiplyScalar(distance).add(controls.target);
    controls.update();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function light(hour) {
    const i = SKY.findIndex((k) => k.hour > hour);
    const a = SKY[i - 1], b = SKY[i];
    const t = (hour - a.hour) / (b.hour - a.hour);
    scene.background.lerpColors(a.sky, b.sky, t);
    sun.color.lerpColors(a.sun, b.sun, t);
    sun.intensity = a.power + (b.power - a.power) * t;
    ambient.intensity = a.ambient + (b.ambient - a.ambient) * t;
    applyWeather();
    // By day the sun crosses the sky; by night a fixed moon takes over.
    const day = Math.min(1, Math.max(0, (hour - 5.5) / 14));
    const angle = Math.PI * (0.16 + day * 0.68);
    sun.position.set(Math.cos(angle) * 55, Math.sin(angle) * 55, 22).add(sun.target.position);
  }

  // Clouds, drought haze and lightning, layered over the time of day.
  function applyWeather() {
    const { type } = world.weather;
    sky.gloom += (GLOOM[type] - sky.gloom) * 0.03;
    sky.haze += ((type === 'drought' ? 1 : 0) - sky.haze) * 0.03;
    const { background } = scene;
    // Cloud takes its brightness from the sky, so nights stay dark.
    const brightness = Math.max(background.r, background.g, background.b);
    cloud.copy(CLOUD).multiplyScalar(brightness * 1.25);
    background.lerp(cloud, sky.gloom * 0.8);
    cloud.copy(HAZE).multiplyScalar(brightness);
    background.lerp(cloud, sky.haze * 0.45);
    sun.intensity *= 1 - sky.gloom * 0.7;
    ambient.intensity *= 1 - sky.gloom * 0.15;
    const flash = (sky.flash / FLASH_SECONDS) ** 2;
    ambient.intensity += flash * 1.6;
    background.lerp(cloud.set('#e8eefc'), flash * 0.4);
  }

  function moveWeather(time) {
    const { weather } = world;
    const dt = Math.max(0, time - sky.last);
    sky.last = time;
    wind.update(world, dt, calm.matches);
    precipitation.update(world, DOWNPOUR[weather.type] ?? 0, isSnowing(weather), dt, time, wind.strength);
    sky.flash = Math.max(0, sky.flash - dt);
    if (weather.type !== 'storm' || dt === 0) return;
    sky.nextFlash -= dt;
    if (sky.nextFlash > 0) return;
    if (!calm.matches) sky.flash = FLASH_SECONDS;
    onLightning();
    sky.nextFlash = 5 + Math.random() * 7;
  }

  function draw(progress, time, selectedId) {
    if (groundChanged) buildGround();
    herd.update(world, progress, time);
    const spot = herd.positionOf(selectedId);
    marker.visible = !!spot;
    if (spot) marker.position.set(spot.x, spot.y + herd.markerHeight(selectedId), spot.z);
    if (following && spot) {
      shift.copy(spot).sub(controls.target).multiplyScalar(0.1);
      controls.target.add(shift);
      camera.position.add(shift);
    }
    const reach = world.size / 2;
    const { target } = controls;
    shift.copy(target);
    target.set(THREE.MathUtils.clamp(target.x, -reach, reach), THREE.MathUtils.clamp(target.y, 0, 5), THREE.MathUtils.clamp(target.z, -reach, reach));
    camera.position.add(shift.subVectors(target, shift));
    controls.update();
    edges.update(performance.now() / 1000, calm.matches);
    moveWeather(time);
    light((world.clock.hour + progress) % 24);
    renderer.render(scene, camera);
  }

  // Finds the animal drawn closest to a point on the canvas, within reach.
  function pick(clientX, clientY, reach = 32) {
    const box = canvas.getBoundingClientRect();
    let found = null;
    for (const [id, { position }] of herd.entries()) {
      projected.copy(position);
      projected.y += 0.25;
      projected.project(camera);
      if (Math.abs(projected.z) > 1) continue;
      const dx = box.left + (projected.x + 1) / 2 * box.width - clientX;
      const dy = box.top + (1 - projected.y) / 2 * box.height - clientY;
      const d = Math.hypot(dx, dy);
      if (d < reach) { reach = d; found = id; }
    }
    return found;
  }

  // Finds the map cell under a point on the canvas. With includeScenery, pointing
  // at a tree or rock means the cell it stands on rather than the land behind it.
  function pickCell(clientX, clientY, includeScenery = false) {
    if (groundChanged) buildGround();
    const box = canvas.getBoundingClientRect();
    pointer.set((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const targets = includeScenery ? [...terrain.surfaces, scenery] : terrain.surfaces;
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
    const [hit] = raycaster.intersectObjects([...edges.plates, ...terrain.surfaces], false);
    return hit?.object.userData.piece ?? null;
  }

  function hoverEdge(piece) {
    edges.hover(piece);
    canvas.style.cursor = piece === null ? '' : 'pointer';
  }

  function showBrush(cells) {
    brush.visible = cells.length > 0;
    if (!cells.length) return;
    const points = [];
    const half = world.size / 2;
    for (const { x, y } of cells) {
      const p = (i, j) => [x + i - half, Math.max(WATER_LEVEL, world.heights[(y + j) * (world.size + 1) + x + i]) + 0.05, y + j - half];
      points.push(...p(0, 0), ...p(0, 1), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(1, 0));
    }
    brush.geometry.dispose();
    brush.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  }

  // While editing, the left button belongs to the tool and the right one rotates.
  function setEditing(on) {
    controls.mouseButtons = on
      ? { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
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
    draw,
    setFollowing,
    resetView,
    pick,
    pickCell,
    pickEdge,
    hoverEdge,
    showEdges: (pieces) => edges.show(world, pieces),
    showBrush,
    setEditing,
    groundEdited: () => { groundChanged = true; },
    refreshPlants: () => { terrain.update(); grass.update(); tintPlants(world); },
  };
}
