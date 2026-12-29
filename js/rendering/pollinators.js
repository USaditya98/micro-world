import * as THREE from 'three';
import { meadowOf } from '../data/meadow.js';
import { graphics } from '../core/graphics.js';
import { busyNow, insectsAt } from '../simulation/insects.js';
import { WIND_DIRECTION } from './wind.js';

// Bees and butterflies around the place that is looked at. They only show how many live
// there: their numbers follow the world, and nothing in the world follows them.
const MOST = { bees: 46, butterflies: 34 };
// Further away than this they are too small to see.
const FROM = 66;
const SHARE = [0.35, 0.7, 1];

function shapeOf(faces) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
  geometry.computeVertexNormals();
  return geometry;
}
// One wing pair, spread to the right from the body. The left one is turned round.
const WING = shapeOf([
  [[0, 0, 0.01], [0.1, 0, 0.095], [0.115, 0, 0.02]], [[0, 0, 0.01], [0.115, 0, 0.02], [0.02, 0, -0.01]],
  [[0, 0, 0], [0.085, 0, -0.015], [0.06, 0, -0.085]], [[0, 0, 0], [0.06, 0, -0.085], [0.012, 0, -0.07]],
]);
const EDGE = shapeOf([[[0.1, 0.001, 0.095], [0.122, 0.001, 0.088], [0.115, 0.001, 0.02]], [[0.122, 0.001, 0.088], [0.126, 0.001, 0.014], [0.115, 0.001, 0.02]], [[0.085, 0.001, -0.015], [0.096, 0.001, -0.022], [0.06, 0.001, -0.085]]]);

function beeShape() {
  const parts = [[0.024, '#e8a51e', 0.02], [0.027, '#3a2a18', -0.004], [0.023, '#f0b52a', -0.026], [0.014, '#3a2a18', -0.044], [0.018, '#4a3520', 0.044]];
  const corners = [], colours = [];
  for (const [r, hex, z] of parts) {
    const { array } = new THREE.IcosahedronGeometry(r, 0).translate(0, 0, z).attributes.position, c = new THREE.Color(hex);
    corners.push(...array);
    for (let i = 0; i < array.length; i += 3) colours.push(c.r, c.g, c.b);
  }
  // Wings, blurred by their speed.
  for (const s of [-1, 1]) {
    corners.push(0, 0.02, 0.012, s * 0.055, 0.045, 0.012, s * 0.045, 0.04, -0.03);
    for (let i = 0; i < 3; i++) colours.push(0.86, 0.9, 0.92);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createPollinators() {
  const group = new THREE.Group();
  const make = (shape, material, most) => {
    const mesh = new THREE.InstancedMesh(shape, material, most);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const both = { roughness: 0.9, side: THREE.DoubleSide };
  const wings = make(WING, new THREE.MeshStandardMaterial(both), MOST.butterflies * 2);
  const edges = make(EDGE, new THREE.MeshStandardMaterial({ ...both, color: '#33261f' }), MOST.butterflies * 2);
  const bees = make(beeShape(), new THREE.MeshStandardMaterial({ ...both, vertexColors: true, flatShading: true }), MOST.bees);
  let flying = { bees: [], butterflies: [] }, near = [], since = 0;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const goalAt = (world, spot) => ({ x: spot.x - world.size / 2, y: spot.h + 0.3 * spot.tall + 0.02, z: spot.y - world.size / 2 });

  function join(world, id) {
    const at = goalAt(world, pick(near)), { insects } = meadowOf(world.biome);
    const kind = pick(Object.keys(insects).filter((one) => Boolean(insects[one].bee) === (id === 'bees'))), { colour, wide = 6 } = insects[kind];
    flying[id].push({ kind, x: at.x + Math.random() * 2 - 1, y: at.y + 0.6 + Math.random(), z: at.z + Math.random() * 2 - 1, goal: at, sits: 0, turn: Math.random() * 6.28, phase: Math.random() * 6.28, grown: 0, leaving: false,
      size: id === 'bees' ? 1.15 + Math.random() * 0.3 : (0.62 + wide * 0.065) * (0.9 + Math.random() * 0.2), colour: new THREE.Color(colour ?? '#fff') });
  }

  function move(world, one, id, dt, wind) {
    const bee = id === 'bees';
    one.phase += dt * (bee ? 3.1 : 2.3);
    one.grown = one.leaving ? one.grown - dt * 0.8 : Math.min(1, one.grown + dt * 1.2);
    if (one.sits > 0) {
      one.sits -= dt;
      if (one.sits <= 0 && near.length) one.goal = goalAt(world, pick(near));
      return;
    }
    const dx = one.goal.x - one.x, dz = one.goal.z - one.z, flat = Math.hypot(dx, dz);
    // Over the grass on the way, and down at the end.
    const above = one.goal.y + Math.min(bee ? 0.45 : 0.9, flat * 0.45), pace = (bee ? 1.7 : 0.95) * Math.min(1, 0.25 + flat);
    const want = Math.atan2(dx, dz) + Math.sin(one.phase * (bee ? 2.2 : 1.7)) * (bee ? 0.5 : 0.95) * Math.min(1, flat);
    const turn = Math.atan2(Math.sin(want - one.turn), Math.cos(want - one.turn));
    one.turn += turn * (1 - Math.exp(-dt * 6));
    const drift = flat > 0.3 ? wind * 0.25 : 0;
    one.x += (Math.sin(one.turn) * pace + WIND_DIRECTION.x * drift) * dt;
    one.z += (Math.cos(one.turn) * pace + WIND_DIRECTION.y * drift) * dt;
    one.y += (above - one.y) * (1 - Math.exp(-dt * 2.6)) + Math.sin(one.phase * (bee ? 5 : 3.4)) * (bee ? 0.06 : 0.22) * Math.min(1, flat) * dt;
    if (flat < 0.07 && Math.abs(one.y - one.goal.y) < 0.12) { Object.assign(one, one.goal); one.sits = bee ? 0.8 + Math.random() * 1.8 : 1.5 + Math.random() * 4; }
  }

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  // Close to their true size beside the camera, and larger further off, where they would be lost.
  const sizeOf = (one, eye) => { const s = Math.min(1, Math.max(0.36, Math.hypot(one.x - eye.x, one.y - eye.y, one.z - eye.z) / 9)); return one.size * one.grown * s; };
  function draw(eye) {
    let count = 0;
    for (const one of flying.butterflies) {
      const size = sizeOf(one, eye);
      const flap = one.sits > 0 ? 1.05 + Math.sin(one.phase * 1.4) * 0.38 : 0.35 + Math.sin(one.phase * 9) * 0.85;
      for (const s of [1, -1]) {
        dummy.position.set(one.x, one.y, one.z);
        // The left wings are a mirror image, which the two-sided material allows.
        dummy.rotation.set(one.sits > 0 ? 0 : -0.15, one.turn, s * flap);
        dummy.scale.set(s * size, size, size);
        dummy.updateMatrix();
        wings.setMatrixAt(count, dummy.matrix);
        edges.setMatrixAt(count, dummy.matrix);
        wings.setColorAt(count, one.colour);
        count += 1;
      }
    }
    wings.count = edges.count = count;
    flying.bees.forEach((one, i) => {
      dummy.position.set(one.x, one.y + 0.02, one.z);
      dummy.rotation.set(0, one.turn, Math.sin(one.phase * 4) * 0.12);
      dummy.scale.setScalar(sizeOf(one, eye));
      dummy.updateMatrix();
      bees.setMatrixAt(i, dummy.matrix);
    });
    bees.count = flying.bees.length;
    for (const mesh of [wings, edges, bees]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (wings.instanceColor) wings.instanceColor.needsUpdate = true;
  }

  // flowers: what createFlowers returned. target is what the camera looks at.
  function update(world, flowers, dt, { camera, target, wind }) {
    const away = camera.position.distanceTo(target);
    since += dt;
    if (since > 0.5 || !near.length) {
      since = 0;
      const reach = Math.min(16, 5 + away * 0.24), half = world.size / 2, x = target.x + half, y = target.z + half;
      near = away > FROM ? [] : flowers.open.filter((spot) => Math.abs(spot.x - x) < reach && Math.abs(spot.y - y) < reach);
      const place = [Math.max(0, Math.min(world.size - 1, Math.floor(x))), Math.max(0, Math.min(world.size - 1, Math.floor(y)))];
      for (const id of Object.keys(MOST)) {
        const lives = near.length ? near.reduce((sum, spot) => sum + insectsAt(world, Math.floor(spot.x), Math.floor(spot.y), id), 0) / near.length : insectsAt(world, ...place, id);
        const wanted = near.length ? Math.round(MOST[id] * SHARE[graphics.values.effects] * lives * busyNow(world, id) * Math.min(1, near.length / 30)) : 0;
        for (let k = 0; k < 4 && flying[id].length < wanted; k++) join(world, id);
        const spare = flying[id].filter((one) => !one.leaving).length - wanted;
        // Those far from here leave first.
        if (spare > 0) [...flying[id]].filter((one) => !one.leaving).sort((a, b) => Math.hypot(b.x - target.x, b.z - target.z) - Math.hypot(a.x - target.x, a.z - target.z)).slice(0, spare).forEach((one) => { one.leaving = true; });
        for (const one of flying[id]) if (Math.hypot(one.x - target.x, one.z - target.z) > reach * 1.7) one.leaving = true;
      }
    }
    for (const id of Object.keys(flying)) {
      for (const one of flying[id]) move(world, one, id, dt, wind);
      flying[id] = flying[id].filter((one) => one.grown > 0 || !one.leaving);
    }
    draw(camera.position);
  }

  return { group, update, get all() { return [...flying.butterflies, ...flying.bees]; }, reset() { flying = { bees: [], butterflies: [] }; near = []; draw(group.position); }, count: () => ({ bees: flying.bees.length, butterflies: flying.butterflies.length }) };
}
