import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { createGrass, createScenery } from './plants.js';
import { createRabbit } from './rabbit.js';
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

  let world = null, terrain = null, grass = null, rabbit = null, content = null;
  let following = false;
  const shift = new THREE.Vector3();

  function disposeContent() {
    if (!content) return;
    scene.remove(content);
    content.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.material?.dispose();
      o.geometry?.dispose();
    });
  }

  function setWorld(next) {
    disposeContent();
    world = next;
    terrain = createTerrain(world);
    grass = createGrass(world);
    rabbit = createRabbit();
    content = new THREE.Group();
    content.add(terrain.group, grass.group, createScenery(world), rabbit.group);
    scene.add(content);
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

  function draw(progress, time) {
    const spot = rabbit.update(world, world.organisms[0], progress, time);
    if (following) {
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

  function setFollowing(on) {
    if (!on) return resetView();
    following = true;
    const offset = camera.position.clone().sub(controls.target);
    if (offset.length() > 13) camera.position.copy(controls.target).add(offset.setLength(13));
    return undefined;
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  return {
    setWorld,
    draw,
    setFollowing,
    refreshPlants: () => { terrain.update(); grass.update(); },
  };
}
