import * as THREE from 'three';
import { ball, bone, loft, mix, TURN } from './models.js';
import { inWeather } from './wet.js';

const JACKET = '#c4633a', DARKER = '#a44f2e', SHIRT = '#efe3cc', TROUSERS = '#4d5b61', BOOTS = '#58402e', SOLES = '#2e2621', LEATHER = '#6d4a30';
const SKIN = '#c98f68', HAIR = '#3b281e', STRAW = '#dcc48d', BAND = '#7a4a30', PACK = '#3f6a58', FLAP = '#345848', ROLL = '#d8a64a', GLASS = '#2b2e33';

// Lengths of the parts of a leg and an arm, and where they begin.
const THIGH = 0.315, SHIN = 0.3, ANKLE = 0.066, HIPS = 0.69, ARM = 0.225;
// Squares covered by one left and one right step, walking and running.
const STRIDE = [1.3, 2.3];

const both = (make) => [-1, 1].flatMap(make);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// A hiker with a hat and a backpack, as tall as the eyes of someone on foot need. Faces +Z,
// with the ground at y = 0.
function build() {
  const root = new THREE.Object3D();
  root.rotation.order = 'YXZ';
  const hips = bone(root, 0, HIPS, 0, [
    [loft([[0.09, 0, 0.115, 0.085], [0.03, 0, 0.13, 0.098], [-0.05, 0, 0.132, 0.1], [-0.1, 0, 0.09, 0.075]], 10), TROUSERS, 0, 0, 0],
    [loft([[0.105, 0, 0.12, 0.09], [0.07, 0, 0.123, 0.093]], 10), LEATHER, 0, 0, 0],
  ]);
  const chest = bone(hips, 0, 0.08, 0, [
    [loft([[-0.055, 0, 0.133, 0.1], [0.05, 0, 0.122, 0.09], [0.2, 0.005, 0.15, 0.102], [0.31, 0, 0.158, 0.098], [0.37, -0.005, 0.12, 0.078], [0.405, -0.005, 0.055, 0.05]], 10), (at) => (at.y < -0.03 ? DARKER : JACKET), 0, 0, 0],
    // An open collar, with the shirt below it.
    [loft([[0.37, 0.004, 0.062, 0.056], [0.43, -0.004, 0.058, 0.054]], 8), DARKER, 0, 0, 0],
    [box(0.05, 0.1, 0.02), SHIRT, 0, 0.36, 0.076],
    // The backpack, its flap, two pockets and a rolled blanket.
    [loft([[0.0, -0.17, 0.115, 0.07], [0.04, -0.18, 0.13, 0.085], [0.26, -0.175, 0.125, 0.08], [0.33, -0.165, 0.1, 0.06]], 8), PACK, 0, 0, 0],
    [loft([[0.25, -0.18, 0.134, 0.09], [0.345, -0.165, 0.105, 0.066]], 8), FLAP, 0, 0, 0],
    [box(0.13, 0.1, 0.05), FLAP, 0, 0.1, -0.262],
    ...both((s) => [
      [box(0.018, 0.12, 0.012), LEATHER, s * 0.05, 0.225, -0.268],
      [box(0.034, 0.27, 0.016), LEATHER, s * 0.092, 0.225, 0.1],
      [box(0.034, 0.018, 0.2), LEATHER, s * 0.092, 0.365, 0.005],
    ]),
    [new THREE.CylinderGeometry(0.048, 0.048, 0.3, 8).rotateZ(Math.PI / 2), ROLL, 0, 0.395, -0.165],
    ...both((s) => [[new THREE.CylinderGeometry(0.052, 0.052, 0.016, 8).rotateZ(Math.PI / 2), LEATHER, s * 0.085, 0.395, -0.165]]),
  ]);
  const head = bone(chest, 0, 0.415, 0, [
    [loft([[-0.03, -0.004, 0.042, 0.042], [0.06, 0.004, 0.04, 0.042]], 8), SKIN, 0, 0, 0],
    [loft([[0.03, 0.035, 0.034, 0.036], [0.06, 0.018, 0.062, 0.066], [0.12, 0.008, 0.078, 0.086], [0.18, 0.002, 0.078, 0.086], [0.23, -0.004, 0.05, 0.056]], 10), (at) => (at.z < -0.012 || at.y > 0.185 ? HAIR : SKIN), 0, 0, 0],
    [ball(0.0125, 0.8, 1.2, 1.1), SKIN, 0, 0.112, 0.094],
    [box(0.036, 0.007, 0.01), '#9a5a4a', 0, 0.072, 0.082],
    ...both((s) => [
      [ball(0.0085, 1, 1.2, 0.6), '#2a201b', s * 0.03, 0.135, 0.0835],
      [box(0.03, 0.008, 0.01), HAIR, s * 0.031, 0.16, 0.087],
      [ball(0.02, 0.5, 1, 0.8), SKIN, s * 0.08, 0.12, 0.002],
    ]),
    // A straw hat, tipped back a little.
    [loft([[0.172, 0, 0.16, 0.168], [0.186, -0.002, 0.152, 0.16]], 14).rotateX(-0.07), STRAW, 0, 0, 0],
    [loft([[0.18, 0, 0.092, 0.1], [0.212, 0, 0.09, 0.098]], 12).rotateX(-0.07), BAND, 0, 0, 0],
    [loft([[0.21, 0, 0.089, 0.097], [0.262, -0.002, 0.08, 0.087], [0.285, -0.004, 0.05, 0.058]], 12).rotateX(-0.07), STRAW, 0, 0, 0],
  ]);
  // Binoculars: on the chest, and at the eyes while watching an animal.
  const glasses = () => both((s) => [
    [new THREE.CylinderGeometry(0.02, 0.026, 0.085, 8).rotateX(Math.PI / 2), GLASS, s * 0.029, 0, 0],
    [new THREE.CylinderGeometry(0.02, 0.02, 0.01, 8).rotateX(Math.PI / 2), '#7fa6b8', s * 0.029, 0, 0.044],
  ]).concat([[box(0.04, 0.014, 0.04), GLASS, 0, 0.008, 0]]);
  const hung = bone(chest, 0, 0.16, 0.128, glasses());
  hung.rotation.x = 1.2;
  const raised = bone(head, 0, 0.134, 0.14, glasses());

  const arms = [-1, 1].map((s) => {
    const upper = bone(chest, s * 0.158, 0.335, 0, [
      [loft([[0.035, 0, 0.034, 0.036], [0.0, 0, 0.053, 0.056], [-0.12, 0, 0.046, 0.05], [-ARM - 0.015, 0, 0.041, 0.044]], 8), JACKET, 0, 0, 0],
    ]);
    const lower = bone(upper, 0, -ARM, 0, [
      [loft([[0.02, 0, 0.038, 0.04], [-0.06, 0, 0.042, 0.044], [-0.085, 0, 0.04, 0.042]], 8), DARKER, 0, 0, 0],
      [loft([[-0.07, 0, 0.031, 0.033], [-0.185, 0.002, 0.023, 0.026]], 8), SKIN, 0, 0, 0],
      [loft([[-0.18, 0.002, 0.018, 0.026], [-0.215, 0.006, 0.02, 0.036], [-0.265, 0.014, 0.014, 0.026]], 7), SKIN, 0, 0, 0],
      [ball(0.014, 0.8, 1.7, 0.9), SKIN, -s * 0.012, -0.212, 0.038],
    ]);
    return { s, upper, lower };
  });
  const legs = [-1, 1].map((s) => {
    const thigh = bone(hips, s * 0.066, -0.04, 0, [
      [loft([[0.03, 0, 0.058, 0.078], [-0.05, 0, 0.069, 0.083], [-0.2, 0.003, 0.057, 0.067], [-THIGH - 0.02, 0.004, 0.049, 0.056]], 9), TROUSERS, 0, 0, 0],
    ]);
    const shin = bone(thigh, 0, -THIGH, 0, [
      [loft([[0.025, 0.004, 0.046, 0.054], [-0.08, -0.006, 0.05, 0.058], [-0.2, -0.002, 0.044, 0.05]], 9), TROUSERS, 0, 0, 0],
      [loft([[-0.185, -0.002, 0.05, 0.056], [-0.215, -0.002, 0.052, 0.058]], 9), SHIRT, 0, 0, 0],
      [loft([[-0.2, 0, 0.043, 0.05], [-SHIN - 0.02, 0.002, 0.042, 0.052]], 9), BOOTS, 0, 0, 0],
    ]);
    const foot = bone(shin, 0, -SHIN, 0, [
      [loft([[-0.022, -0.056, 0.036, 0.032], [-0.012, -0.02, 0.043, 0.046], [-0.018, 0.045, 0.045, 0.038], [-0.032, 0.105, 0.043, 0.026], [-0.036, 0.135, 0.024, 0.018]], 9), BOOTS, 0, 0, 0],
      [box(0.084, 0.016, 0.18), SOLES, 0, -ANKLE + 0.008, 0.034],
    ]);
    return { s, thigh, shin, foot };
  });
  return { root, hips, chest, head, hung, raised, arms, legs };
}

const ease = (from, to, dt, speed) => from + (to - from) * (1 - Math.exp(-dt * speed));

// The person in the Human Forest View, seen from outside.
export function createPerson() {
  const rig = build(), { root, hips, chest, head, hung, raised, arms, legs } = rig;
  const group = new THREE.Group();
  group.visible = false;
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  const parts = [];
  root.traverse((node) => {
    if (!node.userData.geometry) return;
    const mesh = new THREE.InstancedMesh(node.userData.geometry, material, 1);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    parts.push({ node, mesh });
  });
  // How far they are into each thing they do, from 0 to 1, and the count of their strides.
  const does = { walk: 0, run: 0, air: 0, wade: 0, watch: 0 };
  let gait = 0, time = 0, drop = 0, heading = null, lean = 0;

  // body: where the feet are, which way it faces, how fast it goes and what it does. look: where the head turns.
  function update({ x, h, z, facing, speed, far, running, grounded, wet, watching, yaw, tilt }, dt) {
    time += dt;
    const goal = { walk: Math.min(1, speed / 1.2), run: running ? Math.min(1, speed / 3) : 0, air: grounded ? 0 : 1, wade: wet ? 1 : 0, watch: watching && speed < 0.3 && grounded ? 1 : 0 };
    for (const key of Object.keys(does)) does[key] = ease(does[key], goal[key], dt, key === 'air' ? 14 : 8);
    const { walk, run, air, wade, watch } = does;
    gait += far / mix(...STRIDE, run);
    const turned = heading === null ? 0 : Math.atan2(Math.sin(facing - heading), Math.cos(facing - heading));
    heading = facing;
    if (dt > 0) lean = ease(lean, Math.max(-1, Math.min(1, turned / dt / 5)) * (0.04 + 0.1 * run) * walk, dt, 7);

    const idle = 1 - walk, beat = TURN * gait, still = Math.sin(time * 0.5) * idle * (1 - air);
    const reach = mix(0.5, 0.7, run) * walk * (1 - air), lift = mix(0.85, 1.65, run) * walk * (1 - air);
    let tallest = 0;
    legs.forEach(({ s, thigh, shin, foot }) => {
      const at = beat + (s > 0 ? Math.PI : 0), swing = Math.max(0, Math.cos(at));
      const up = Math.sin(at) * reach + run * walk * 0.16 + swing * walk * 0.12 + air * (s > 0 ? 0.75 : 0.2) + s * still * 0.025;
      const knee = 0.05 + swing ** 1.3 * lift + Math.max(0, -Math.sin(at)) * 0.18 * walk + air * (s > 0 ? 1.15 : 0.6) + 0.03 * Math.max(0, s * still);
      thigh.rotation.set(-up, 0, s * 0.035 * idle);
      shin.rotation.x = knee;
      // Flat on the ground, and pointing down behind.
      foot.rotation.x = (up - knee) * (1 - 0.55 * swing * walk) + 0.35 * air;
      tallest = Math.max(tallest, 0.04 + Math.cos(up) * THIGH + Math.cos(up - knee) * SHIN + ANKLE);
    });
    // Whichever foot is lower stands on the ground. Runners leave it between their steps.
    const hop = run * walk * (1 - air) * 0.05 * Math.abs(Math.cos(beat));
    drop = tallest;
    hips.position.set(Math.sin(beat) * 0.012 * walk + still * 0.012, drop + hop, 0);
    hips.rotation.set(0, -Math.sin(beat) * 0.1 * walk, Math.sin(beat) * 0.03 * walk);
    const breath = Math.sin(time * mix(1.7, 4, run)) * 0.012;
    chest.rotation.set(0.03 + 0.05 * walk + 0.15 * run * walk + 0.1 * air + breath, Math.sin(beat) * (0.17 + 0.1 * run) * walk, -Math.sin(beat) * 0.03 * walk - still * 0.01);

    arms.forEach(({ s, upper, lower }) => {
      const at = beat + (s > 0 ? Math.PI : 0), swing = Math.sin(at) * mix(0.42, 0.75, run) * walk;
      const bend = mix(mix(0.22, 0.34, walk), 1.5, run * walk);
      const free = 1 - watch;
      upper.rotation.set(
        free * (swing - run * walk * -0.12 - 0.5 * air - wade * 0.25 + breath) - watch * 1.42,
        -s * watch * 0.55,
        s * free * (0.09 + 0.06 * run + 0.75 * air + 0.55 * wade) + s * watch * 0.12,
      );
      lower.rotation.set(-(free * (bend + air * 0.4 + wade * 0.5) + watch * 1.86), 0, -s * watch * 0.12);
    });
    // The head follows the eyes as far as a neck can turn.
    const side = Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw)), sees = Math.abs(side) > 2.1 ? 0 : Math.max(-1.05, Math.min(1.05, side));
    head.rotation.y = ease(head.rotation.y, sees * 0.85 - chest.rotation.y - hips.rotation.y + idle * (1 - watch) * Math.sin(time * 0.37) * 0.1, dt, 8);
    head.rotation.x = ease(head.rotation.x, -Math.max(-0.5, Math.min(0.35, tilt)) * 0.6 - chest.rotation.x * 0.7, dt, 8);
    raised.scale.setScalar(watch > 0.6 ? 1 : 0.0001);
    hung.scale.setScalar(watch > 0.6 ? 0.0001 : 1);

    root.position.set(x, h, z);
    root.rotation.set(0, Math.PI - facing, lean);
    root.updateMatrixWorld(true);
    for (const { node, mesh } of parts) {
      mesh.setMatrixAt(0, node.matrixWorld);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    update,
    get gait() { return gait; },
    // Unseen through their own eyes, except for their shadow.
    show(seen) { material.colorWrite = material.depthWrite = seen; },
  };
}
