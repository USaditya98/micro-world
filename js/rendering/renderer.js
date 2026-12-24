import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { WATER_LEVEL } from '../config.js';
import { createHerd } from './herd.js';
import { createGrass, createScenery } from './plants.js';
import { createTerrain } from './terrain.js';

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

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 300);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = 7;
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
    groundChanged = false;
  }

  function setWorld(next) {
    world = next;
    buildGround();
    if (herd) {
      scene.remove(herd.group);
      for (const mesh of herd.group.children) { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
    }
    herd = createHerd();
    scene.add(herd.group);
    resetView();
  }

  function resetView() {
    following = false;
    // Step back to fit the slab. Narrow phones crop its corners slightly so it stays readable.
    const distance = Math.min(150, 74 * Math.max(1, 1.65 / camera.aspect));
    controls.target.set(0, 0, 0);
    camera.position.set(0.62, 0.62, 0.78).normalize().multiplyScalar(distance);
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
    // By day the sun crosses the sky; by night a fixed moon takes over.
    const day = Math.min(1, Math.max(0, (hour - 5.5) / 14));
    const angle = Math.PI * (0.16 + day * 0.68);
    sun.position.set(Math.cos(angle) * 55, Math.sin(angle) * 55, 22);
  }

  function draw(progress, time, selectedId) {
    if (groundChanged) buildGround();
    herd.update(world, progress, time);
    const spot = herd.positionOf(selectedId);
    marker.visible = !!spot;
    if (spot) marker.position.set(spot.x, spot.y + 1.75, spot.z);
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
    light((world.clock.hour + progress) % 24);
    renderer.render(scene, camera);
  }

  // Finds the animal drawn closest to a point on the canvas, within reach.
  function pick(clientX, clientY, reach = 32) {
    const box = canvas.getBoundingClientRect();
    let found = null;
    for (const [id, { position }] of herd.entries()) {
      projected.copy(position);
      projected.y += 0.4;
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
    return { x: limit(hit.point.x), y: limit(hit.point.z) };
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
    if (offset.length() > 13) camera.position.copy(controls.target).add(offset.setLength(13));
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
    showBrush,
    setEditing,
    groundEdited: () => { groundChanged = true; },
    refreshPlants: () => { terrain.update(); grass.update(); },
  };
}
