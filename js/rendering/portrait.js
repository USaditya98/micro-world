import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { calm } from '../core/calm.js';
import { SPECIES } from '../data/species.js';
import { coat, refine } from './close-up.js';
import { clean, createIsland } from './diorama.js';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';
import { createPedestal } from './pedestal.js';

// One animal at a time, close up. The herd draws hundreds of simple bodies; here there is
// time to round them off and to give them fur, feathers and bright eyes.
const still = { walk: 0, run: 0, fly: 0, rest: 0, down: 0, eat: 0, stalk: 0 };
// What an animal can be shown doing. The poses are those of the living world.
export const ACTIONS = {
  stand: { name: 'Stand', does: {} },
  walk: { name: 'Walk', does: { walk: 1 }, pace: 1.5 },
  run: { name: 'Run', does: { walk: 1, run: 1 }, pace: 3.4 },
  fly: { name: 'Fly', does: { fly: 1 }, pace: 0 },
  eat: { name: 'Eat', does: { down: 1, eat: 1 } },
  rest: { name: 'Rest', does: { rest: 1 } },
};
export const actionsOf = (id) => Object.keys(ACTIONS).filter((action) => (SPECIES[id].flies ? action !== 'run' && (action !== 'walk' || SPECIES[id].swims) : action !== 'fly' || SPECIES[id].glides));

// A soft room of light, for reflections in the eyes.
function surroundings(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 at; void main() { at = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 at; void main() { vec3 c = mix(vec3(0.24, 0.22, 0.16), vec3(0.72, 0.82, 0.9), smoothstep(-0.25, 0.35, at.y)); c += vec3(5.0, 4.6, 4.0) * smoothstep(0.9, 0.98, dot(at, normalize(vec3(0.5, 0.65, 0.6)))); gl_FragColor = vec4(c, 1.0); }',
  })));
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(scene, 0.02);
  maker.dispose();
  return texture;
}

const HOME_RADIUS = 6.4;
// onTurn is told when the model starts or stops turning by itself.
export function createPortrait(canvas, onTurn = () => {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.environment = surroundings(renderer);
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight('#cfe4ff', 1.3);
  rim.position.set(-3, 3, -4);
  scene.add(sun, rim);
  // The light reaches as far as what is shown.
  function light(reach) {
    sun.position.set(3, 5, 3.6).multiplyScalar(reach / 2.4);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 6 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, minPolarAngle: 0.35, maxPolarAngle: 1.62, autoRotateSpeed: 0.9 });
  const turn = (on) => { controls.autoRotate = on; onTurn(on); };
  controls.addEventListener('start', () => turn(false));

  let shown = null, pedestal = null, habitat = null, ahead = 0, room = { wide: 1, high: 1, far: 1 }, action = 'stand', gait = 0, last = 0, frame = 0;
  const does = { ...still };

  // Puts the camera where everything fits.
  function frameOn(wide, high, middle, far, lift) {
    room = { wide, high, far: Math.hypot(far, lift) };
    ahead = 0;
    controls.minDistance = room.far * 0.45;
    controls.maxDistance = room.far * 1.5;
    controls.target.set(0, middle, 0);
    camera.position.set(far * 0.657, middle + lift, far * 0.754);
    turn(!calm.matches);
    resize();
  }
  const frameModel = () => { light(2.7); frameOn(3.5, shown.high + 1.35, shown.high * 0.5 - 0.3, 7.2, 1.7); };

  function leaveHabitat() {
    if (!habitat) return;
    scene.remove(habitat.group);
    clean(habitat.group);
    habitat = null;
    shown.stand.visible = pedestal.visible = true;
  }

  function show(id, colour) {
    leaveHabitat();
    if (shown) {
      scene.remove(shown.stand);
      shown.stand.traverse((node) => { if (node.isMesh) { node.geometry.dispose(); node.material.dispose(); } });
    }
    const model = (MODELS[id] ?? NATIVE_MODELS[id])();
    const material = coat(Boolean(SPECIES[id].flies));
    const nodes = [];
    model.root.traverse((node) => { if (node.userData.geometry) nodes.push(node); });
    for (const node of nodes) {
      const mesh = new THREE.Mesh(refine(node.userData.geometry), material);
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
    Object.assign(does, still);
    action = 'stand';
    gait = 0;
    model.pose({ ...does, gait, antlered: 1, time: 0 });
    // Every animal fills the picture, however small it is.
    const stand = new THREE.Group();
    stand.add(model.root);
    stand.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(stand), size = box.getSize(new THREE.Vector3());
    const scale = 2.05 / Math.max(size.y, size.z * 0.85, size.x);
    stand.scale.setScalar(scale);
    const centre = box.getCenter(new THREE.Vector3());
    // Perched birds are made to sit above their feet.
    model.root.position.set(0, -box.min.y, -centre.z);
    scene.add(stand);
    shown = { model, stand, scale, high: size.y * scale };
    if (pedestal) { scene.remove(pedestal); clean(pedestal); }
    pedestal = createPedestal(colour);
    scene.add(pedestal);
    frameModel();
  }

  // Shows a few of them on a piece of the place where they live, or goes back to the model.
  function visit(place, cast) {
    leaveHabitat();
    if (!place) return frameModel();
    habitat = createIsland(place, cast);
    scene.add(habitat.group);
    shown.stand.visible = pedestal.visible = false;
    const radius = place === 'home' ? HOME_RADIUS : 3.5;
    light(radius * 1.25);
    return frameOn(radius * 2.65, radius * 1.5, radius * 0.06, radius * 3.4, radius * 1.35);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Everything fits between the buttons above and below it, however narrow the picture.
    const free = Math.max(0.5, 1 - 112 / height), half = Math.max((room.high * (height < 420 ? 0.8 : 1)) / free, room.wide / camera.aspect) / 2;
    camera.fov = Math.min(75, THREE.MathUtils.radToDeg(Math.atan(half / room.far)) * 2);
    camera.updateProjectionMatrix();
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!shown) return;
    const { does: goal, pace = 0 } = ACTIONS[action];
    for (const part of Object.keys(does)) does[part] += ((goal[part] ?? 0) - does[part]) * (1 - Math.exp(-dt * 6));
    const { model } = shown;
    gait += dt * pace * model.cadence * (1 - does.run * 0.25) * 0.75;
    model.pose({ ...does, gait, antlered: 1, time: now / 1000 });
    model.root.position.y = shown.lift ?? (shown.lift = model.root.position.y);
    model.root.position.y += (Math.sin(Math.PI * (gait % 1)) * model.hop * (1 + does.run * 0.8) * does.walk + does.fly * (0.6 + Math.sin(now / 420) * 0.04)) * model.size;
    // Open wings need more room.
    shown.stand.scale.setScalar(shown.scale * (1 - 0.42 * does.fly));
    if (ahead) {
      const part = Math.abs(ahead) < 0.002 ? ahead : ahead * (1 - Math.exp(-dt * 7));
      ahead -= part;
      camera.position.sub(controls.target).applyAxisAngle(camera.up, part).add(controls.target);
    }
    habitat?.update(calm.matches ? 0 : now / 1000);
    controls.update(dt);
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame((now) => { last = now; draw(now); });

  return {
    show,
    set action(name) { action = name; },
    visit,
    get visiting() { return Boolean(habitat); },
    get turning() { return controls.autoRotate; },
    set turning(on) { turn(on); },
    // Turns the model a little to one side.
    spin(angle) { turn(false); ahead += angle; },
    dispose() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      controls.dispose();
      clean(scene);
      scene.environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
