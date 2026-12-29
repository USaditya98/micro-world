import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { biomeOf } from '../data/biomes.js';
import { SPECIES } from '../data/species.js';
import { bodyOf } from '../simulation/soil.js';
import { isInside } from '../simulation/nests.js';
import { isAdult } from '../simulation/organism.js';
import { natureOf, oldness } from '../simulation/traits.js';
import { cellAt, isIce, isWet } from '../world/grid.js';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';
import { HEREDITY } from '../data/traits.js';
import { FOREST } from '../data/trees.js';
import { perchOf } from './trees.js';
import { surfaceHeight } from './terrain.js';
import { inWeather } from './wet.js';
import { waterUniforms } from './water-light.js';
import { PRINTS } from './tracks.js';
import { graphics } from '../core/graphics.js';
import { coat, refine as roundOff } from './close-up.js';
import { stepApart } from '../core/apart.js';
import { inOnePiece, lighter } from './lighter.js';

// Animals lower than this many dots on the screen get a simpler shape, by how much detail
// is wanted. Those lower than SPECK are drawn in one piece, without a shadow or reflection.
const PLAIN_BELOW = [90, 48, 26], SPECK = 13;
// Animals this far out of sight are not drawn. Their shadows and reflections may still show.
const OUT_OF_SIGHT = 5;

// On a walk, animals taller than this many dots are rounded off and get fur. So many of each
// kind at most, and how finely, by how much detail is wanted.
const FURRED_FROM = 72, FURRED = [2, 4, 7], ROUNDS = [1, 1, 1];

// Half the length and width of a car that they keep clear of.
const CAR = { long: 1.75, wide: 0.78 };

// Climbers go up a tree beside them for these, and how quickly.
const UP_FOR = new Set(['rest', 'sleep', 'eat', 'idle', 'alert', 'nurse', 'hide']), CLIMBS = 2.4;
const AROUND = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function treeBeside(world, { x, y }, first) {
  for (let k = 0; k < 9; k++) {
    const [dx, dy] = AROUND[(k + first) % 9], tree = cellAt(world, x + dx, y + dy)?.tree;
    if (tree && !tree.dead && tree.growth >= FOREST.shelter) return { tree, x: x + dx + 0.5, y: y + dy + 0.5 };
  }
  return null;
}

const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

// Over the treetops. Water birds keep low.
const FLYING_HEIGHT = 8.8, LOW_FLIGHT = 2.1;
// How quickly animals follow their route, change what they do, and turn, per second.
const FOLLOWS = 7, CHANGES = 6, TURNS = 9;
// States that look like another one.
const LOOKS = { alert: 'idle', sleep: 'rest', hide: 'rest', nurse: 'eat', build: 'eat', guard: 'hunt', swim: 'idle' };

// Old coats turn grey. A colour can only be multiplied, so each part gets the tint that
// takes its own average colour most of the way to grey.
function greyOf(geometry) {
  const colours = geometry.attributes.color, mean = [0, 0, 0];
  if (!colours) return new THREE.Color(1, 1, 1);
  for (let i = 0; i < colours.count; i++) for (let k = 0; k < 3; k++) mean[k] += colours.array[i * colours.itemSize + k] / colours.count;
  const grey = (mean[0] * 0.3 + mean[1] * 0.55 + mean[2] * 0.15) * 1.25 + 0.06;
  return new THREE.Color(...mean.map((v) => Math.min(3, grey / Math.max(0.02, v))));
}
const tint = new THREE.Color();

// Draws every animal. Each species has one rig that is posed for each animal in
// turn and copied into instanced meshes, so draw calls do not grow with numbers.
// onRun is told where a running animal's feet come down.
export function createHerd(world, tracks, { onRun }) {
  const group = new THREE.Group();
  const kinds = {}, bodies = {};
  // Only the animals of the place that is shown.
  for (const id of biomeOf(world).animals) {
    const model = (MODELS[id] ?? NATIVE_MODELS[id])();
    // Room for the living plus bodies that are still decomposing.
    const capacity = SPECIES[id].maxPopulation * 2;
    const parts = [], body = new THREE.Box3();
    model.root.updateMatrixWorld(true);
    model.root.traverse(({ userData, matrixWorld }) => {
      if (!userData.geometry) return;
      userData.geometry.computeBoundingBox();
      body.union(userData.geometry.boundingBox.clone().applyMatrix4(matrixWorld));
    });
    bodies[id] = { high: body.max.y - Math.min(0, body.min.y), long: Math.max(body.max.x - body.min.x, body.max.z - body.min.z), wide: Math.min(body.max.x - body.min.x, body.max.z - body.min.z) };
    model.root.traverse((node) => {
      if (!node.userData.geometry) return;
      const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
      const mesh = new THREE.InstancedMesh(node.userData.geometry, material, capacity);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      const full = node.userData.geometry;
      let plain = null;
      parts.push({ node, mesh, grey: greyOf(full), full, get plain() { return (plain ??= lighter(full)); } });
    });
    model.root.rotation.order = 'YXZ';
    kinds[id] = { id, model, parts, capacity, count: 0, near: Infinity, isPlain: false, isSpeck: false };
  }

  // The fine bodies are made one part at a time, so that nothing stutters.
  let closer = false, coats = null;
  // Made at the start of a walk, so that no animal has to wait for its fur.
  function makeCoats() {
    coats = [coat(false, true), coat(true, true)];
    const nothing = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) nothing.setAttribute(name, new THREE.Float32BufferAttribute([], 3));
    for (const material of coats) {
      const nobody = new THREE.InstancedMesh(nothing, material, 1);
      nobody.setColorAt(0, new THREE.Color(1, 1, 1));
      nobody.receiveShadow = nobody.castShadow = true;
      nobody.visible = false;
      group.add(nobody);
    }
  }
  function furParts(kind) {
    const level = graphics.values.detail, most = FURRED[level];
    if (!closer || !most) return;
    kind.fine ??= { parts: [], count: 0, ready: false, material: coats[SPECIES[kind.id].flies ? 1 : 0] };
    const { fine } = kind;
    if (fine.ready) return;
    const part = kind.parts[fine.parts.length];
    const mesh = new THREE.InstancedMesh(roundOff(part.full, ROUNDS[level]), fine.material, most);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = mesh.visible = false;
    group.add(mesh);
    fine.parts.push({ node: part.node, mesh, grey: part.grey });
    fine.ready = fine.parts.length === kind.parts.length;
  }

  const seen = new Map();
  let frame = 0, last = 0, sharp = 1;

  const STILL = { walk: 0, run: 0, fly: 0, rest: 0, down: 0, eat: 0, stalk: 0, gait: 0, antlered: 1, time: 0 };
  function speckOf({ model, parts, capacity }) {
    const { root } = model;
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1);
    model.pose(STILL);
    root.updateMatrixWorld(true);
    const mesh = new THREE.InstancedMesh(inOnePiece(parts.map((part) => ({ geometry: part.plain, matrix: part.node.matrixWorld }))), parts[0].mesh.material, capacity);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, node: root, grey: parts[0].grey };
  }

  // Each kind is drawn as finely as its nearest animal needed a moment ago.
  function refine(kind, dots) {
    const tall = (kind.model.markerAt * 0.8 * dots) / Math.max(1, kind.near), below = PLAIN_BELOW[graphics.values.detail];
    const isPlain = tall < below * (kind.isPlain ? 1.15 : 1);
    kind.isSpeck = tall < SPECK * (kind.isSpeck ? 1.15 : 1);
    if (isPlain !== kind.isPlain) for (const part of kind.parts) part.mesh.geometry = isPlain ? part.plain : part.full;
    kind.isPlain = isPlain;
    if (kind.isSpeck) kind.speck ??= [speckOf(kind)];
    for (const { mesh } of kind.isSpeck ? kind.parts : kind.speck ?? []) mesh.visible = false;
  }

  const frustum = new THREE.Frustum(), sight = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), OUT_OF_SIGHT);
  let eye = null;

  // progress runs 0..1 across the last tick; time is seconds of running simulation.
  // dots is how tall one step looks from one step away.
  function update(world, progress, time, camera, dots) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    eye = camera.position;
    sharp = dots;
    frame += 1;
    let made = false;
    const dt = Math.max(0, Math.min(0.1, time - last));
    last = time;
    if (dt > 0) makeRoom(world, dt);
    for (const kind of Object.values(kinds)) {
      if (kind.near < Infinity) refine(kind, dots);
      if (!made && closer && !kind.fine?.ready && kind.near < 30) { furParts(kind); made = true; }
      kind.count = 0;
      if (kind.fine) kind.fine.count = 0;
      kind.near = Infinity;
    }
    for (const animal of world.organisms) {
      const kind = kinds[animal.speciesId];
      if (!kind) continue;
      if (kind.count < kind.capacity) place(world, animal, kind, progress, time, dt);
    }
    for (const kind of Object.values(kinds)) {
      for (const { mesh } of kind.isSpeck ? kind.speck : kind.parts) {
        mesh.count = kind.count;
        mesh.visible = kind.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      for (const { mesh } of kind.fine?.parts ?? []) {
        mesh.count = kind.fine.count;
        mesh.visible = kind.fine.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    for (const [id, entry] of seen) if (entry.frame !== frame) seen.delete(id);
  }

  // Those that stand in each other step apart.
  function makeRoom(world, dt) {
    const standing = [];
    for (const animal of world.organisms) {
      const entry = seen.get(animal.id);
      if (!entry || entry.x === null) continue;
      const { swims, flies, maturity } = SPECIES[animal.speciesId];
      if (!animal.alive || entry.lift > 0.4 || (flies && !swims) || isInside(world, animal)) { entry.aside = null; continue; }
      const { long, wide } = bodies[animal.speciesId], grown = (kinds[animal.speciesId].model.size ?? 1) * (0.45 + 0.55 * Math.min(1, animal.age / maturity));
      entry.half = { long: Math.max(0.12, long * 0.42 * grown), wide: Math.max(0.1, wide * 0.5 * grown) };
      standing.push(entry);
    }
    stepApart(standing, dt, (entry, aside) => fits(world, entry, aside));
  }
  // Not into the water, a trunk, or up a cliff.
  function fits(world, entry, aside) {
    const x = entry.x + aside.x * 0.25, y = entry.y + aside.y * 0.25, cell = cellAt(world, Math.floor(x), Math.floor(y)), from = cellAt(world, Math.floor(entry.x), Math.floor(entry.y));
    if (!cell || cell === from) return Boolean(cell);
    return cell.type !== 'rock' && !cell.tree && isWet(world, cell) === isWet(world, from) && Math.abs(surfaceHeight(world, x, y) - surfaceHeight(world, entry.x, entry.y)) < 0.35;
  }

  // How far an animal at x, y has to be to the side of the car, so that it does not stand in it.
  let car = null;
  function stepAside(entry, x, y, wide) {
    const dx = x - car.x, dy = y - car.y, along = Math.abs(dx * car.sin - dy * car.cos), side = dx * car.cos + dy * car.sin;
    const near = Math.min(1, Math.max(0, (CAR.long + wide + 0.9 - along) / 0.9)), room = CAR.wide + wide;
    if (!near || Math.abs(side) >= room) { entry.side = 0; return 0; }
    entry.side ||= side < 0 ? -1 : 1;
    return (entry.side * room - side) * near * near * (3 - 2 * near);
  }

  function place(world, animal, kind, progress, time, dt) {
    let entry = seen.get(animal.id);
    if (!entry) {
      const h = hash(animal.id);
      // A small personal offset keeps animals sharing a cell apart.
      entry = { nature: natureOf(animal), heading: h * 6.28, phase: h * 40, dx: Math.cos(h * 50) * 0.22, dy: Math.sin(h * 50) * 0.22, position: new THREE.Vector3(), lift: null, x: null, y: null, gait: h, pace: 0, pitch: 0, roll: 0, tread: 0, does: null };
      seen.set(animal.id, entry);
    }
    entry.frame = frame;

    const { trail } = animal;
    const legs = trail.length - 1;
    const along = Math.min(progress * legs, legs);
    const i = Math.min(Math.floor(along), Math.max(0, legs - 1));
    const stride = along - i;
    const a = trail[i], b = trail[Math.min(i + 1, legs)];
    const moving = legs > 0;
    // Up in the leaves, a little off the middle, so that several can share a tree.
    const up = SPECIES[animal.speciesId].arboreal && animal.alive && !moving && UP_FOR.has(animal.state) ? treeBeside(world, animal, Math.floor(entry.phase) % 9) : null;
    let goalX = up ? up.x + entry.dx * 1.6 : a.x + (b.x - a.x) * stride + 0.5 + entry.dx;
    let goalY = up ? up.y + entry.dy * 1.6 : a.y + (b.y - a.y) * stride + 0.5 + entry.dy;
    if (entry.aside && !up) { goalX += entry.aside.x; goalY += entry.aside.y; }
    if (car && !up && !(entry.lift > 1)) {
      const much = stepAside(entry, goalX, goalY, Math.min(0.6, bodies[animal.speciesId].long * 0.36));
      goalX += much * car.cos;
      goalY += much * car.sin;
    }
    const quick = Math.max(1, world.speed * 0.8);
    // Follows its route a little behind, which rounds the corners and lets it speed up
    // and slow down. Anything that was moved far away is simply there.
    const fresh = entry.x === null || Math.hypot(goalX - entry.x, goalY - entry.y) > 4;
    const pull = fresh ? 1 : 1 - Math.exp(-dt * FOLLOWS * quick);
    const dx = fresh ? 0 : (goalX - entry.x) * pull, dy = fresh ? 0 : (goalY - entry.y) * pull;
    if (fresh) { entry.x = goalX; entry.y = goalY; } else { entry.x += dx; entry.y += dy; }
    const { x, y } = entry;
    const went = Math.hypot(dx, dy);
    let turned = 0;
    if (dt > 0) {
      entry.pace += (went / dt / quick - entry.pace) * Math.min(1, dt * 12);
      if (animal.alive && entry.pace > 0.12 && went > 0) {
        const turn = Math.atan2(dx, dy) - entry.heading;
        turned = Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * TURNS * quick));
        entry.heading += turned;
      }
    }

    // Looks at whoever is walking by.
    if (animal.state === 'alert' && animal.alive && world.walker && !moving && dt > 0) {
      const turn = Math.atan2(world.walker.x - animal.x, world.walker.y - animal.y) - entry.heading;
      entry.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 5));
    }

    // Out of sight below ground.
    if (!moving && animal.alive && isInside(world, animal)) {
      entry.tread = 0;
      entry.position.set(x - world.size / 2, surfaceHeight(world, x, y), y - world.size / 2);
      entry.markerAt = 0.7;
      return;
    }

    const { model } = kind;
    const { root } = model;
    const grown = Math.min(1, animal.age / SPECIES[animal.speciesId].maturity);
    let ground = surfaceHeight(world, x, y);
    // Standing on the ice rather than the lake bed.
    if (world.water.frozen && isIce(world, Math.floor(x), Math.floor(y))) ground = Math.max(ground, waterUniforms.waterHeight.value);
    const running = moving && ['flee', 'hunt', 'protect', 'play', 'startled'].includes(animal.state);
    if (went > 0 && animal.alive && PRINTS[animal.speciesId]) {
      const { print } = entry;
      if (!print || Math.hypot(print.x - x, print.y - y) >= PRINTS[animal.speciesId].step) {
        if (tracks.marks(world, x, y)) tracks.add(world, animal.speciesId, x, y, ground, entry.heading);
        entry.print = { x, y };
        if (running) onRun(world, x, y, entry.position);
      }
    }
    let flying = false, afloat = false;
    if (SPECIES[animal.speciesId].swims) {
      const cell = cellAt(world, animal.x, animal.y);
      afloat = isWet(world, cell) || animal.state === 'swim';
      flying = animal.alive && moving && animal.state !== 'swim';
      if (afloat && !flying) ground = Math.max(ground, (cell?.river ?? waterUniforms.waterHeight.value) - (world.water.frozen ? 0 : 0.06));
      const lift = flying ? LOW_FLIGHT : 0;
      entry.lift = entry.lift === null ? lift : entry.lift + (lift - entry.lift) * 0.08;
      ground = Math.max(ground, WATER_LEVEL) + entry.lift;
    } else if (SPECIES[animal.speciesId].flies) {
      // Crossing a gap between pieces of land counts as open water.
      const { tree, type } = cellAt(world, animal.x, animal.y) ?? { tree: null, type: 'water' };
      flying = animal.alive && (moving || (type === 'water' && !tree));
      const perch = tree?.growth >= FOREST.blocks && animal.alive && (animal.state !== 'eat' || SPECIES[animal.speciesId].diet.nuts) ? perchOf(tree) : 0;
      const lift = flying ? FLYING_HEIGHT : perch;
      // Birds climb and settle smoothly instead of jumping between heights.
      entry.lift = entry.lift === null ? lift : entry.lift + (lift - entry.lift) * 0.08;
      ground = Math.max(ground, WATER_LEVEL) + entry.lift;
    }
    let gliding = 0;
    if (SPECIES[animal.speciesId].arboreal) {
      const lift = up ? perchOf(up.tree) : 0, before = entry.lift ?? lift;
      entry.lift = before + (lift - before) * (1 - Math.exp(-dt * CLIMBS * quick * (lift < before ? 0.6 : 1)));
      if (!animal.alive) entry.lift = 0;
      if (SPECIES[animal.speciesId].glides && before - entry.lift > 0 && entry.lift > 0.35 && moving) gliding = 1;
      ground += entry.lift;
    }
    entry.position.set(x - world.size / 2, ground, y - world.size / 2);
    entry.markerAt = model.markerAt;
    root.position.copy(entry.position);
    // How far it is into each thing it does. Changes take a moment.
    const state = LOOKS[animal.state] ?? animal.state;
    const still = state === 'eat' || state === 'drink';
    const walks = Math.min(1, Math.max(0, (entry.pace - 0.1) / 0.6));
    const now = { walk: walks, run: running ? 1 : 0, fly: flying ? 1 : gliding, rest: state === 'rest' && !moving ? 1 : 0, down: still && !moving ? 1 : 0, eat: state === 'eat' && !moving ? 1 : 0, stalk: state === 'stalk' ? 1 : state === 'hunt' ? 0.4 : 0 };
    if (!animal.alive) for (const key of Object.keys(now)) now[key] = 0;
    entry.does ??= now;
    const change = 1 - Math.exp(-dt * CHANGES * quick);
    for (const key of Object.keys(now)) entry.does[key] += (now[key] - entry.does[key]) * change;
    const { does } = entry;
    entry.gait += went * model.cadence * (1 - does.run * 0.25);
    root.position.y += Math.sin(Math.PI * (entry.gait % 1)) * model.hop * (1 + does.run * 0.8) * does.walk * (1 - does.fly) * (afloat ? 0 : 1);
    // Walkers stand along the slope, and lean into a turn.
    let pitch = 0;
    if (!flying && !afloat && animal.alive && !entry.lift) {
      const ex = Math.sin(entry.heading) * 0.3, ey = Math.cos(entry.heading) * 0.3;
      pitch = -Math.atan((surfaceHeight(world, x + ex, y + ey) - surfaceHeight(world, x - ex, y - ey)) / 0.6) * 0.8;
      pitch = Math.max(-0.6, Math.min(0.6, pitch));
    }
    if (dt > 0) {
      entry.pitch += (pitch - entry.pitch) * (1 - Math.exp(-dt * 10 * quick));
      const lean = Math.max(-1, Math.min(1, turned / dt / quick / 6)) * (0.05 + 0.13 * does.run + 0.5 * does.fly);
      entry.roll += (-lean - entry.roll) * (1 - Math.exp(-dt * 6));
    }
    entry.tread = flying || afloat || entry.lift > 0.3 ? 0 : 0.14 + model.size * 0.24;
    ball.center.copy(entry.position);
    if (!frustum.intersectsSphere(ball)) return;
    kind.near = Math.min(kind.near, eye.distanceTo(entry.position));
    // Bodies shrink into the ground as they fall apart.
    const left = animal.alive ? 1 : 0.45 + 0.55 * Math.min(1, animal.remains / bodyOf(animal));
    if (!animal.alive) root.position.y += 0.12 * model.size * left;
    root.rotation.set(animal.alive ? entry.pitch : 0, entry.heading, animal.alive ? entry.roll : Math.PI / 2);
    // No two are quite the same size or shade, and the old are a little thinner.
    const age = oldness(animal);
    const size = model.size * (0.45 + 0.55 * grown) * (1 + (entry.nature.size - 0.5) * 2 * HEREDITY.size) * left;
    root.scale.set(size * (1 - age * 0.12), size * (1 - age * 0.04), size);
    if (kind.isSpeck) root.updateMatrixWorld(true);
    else model.pose({ ...does, gait: entry.gait, antlered: animal.sex === 'male' && isAdult(animal) ? Math.min(1, 0.35 + 0.65 * (animal.age / SPECIES[animal.speciesId].maturity - 1)) : 0, time: time + entry.phase });
    if (!kind.isSpeck) root.updateMatrixWorld(true);
    const shade = 1 + (entry.nature.shade - 0.5) * 2 * HEREDITY.shade;
    const { fine } = kind, furred = closer && fine?.ready && !kind.isSpeck && fine.count < fine.parts[0].mesh.instanceMatrix.count && (model.markerAt * 0.8 * grown * sharp) / Math.max(0.5, eye.distanceTo(entry.position)) > FURRED_FROM * (entry.furred ? 0.9 : 1);
    entry.furred = Boolean(furred);
    const set = furred ? fine : kind;
    for (const { node, mesh, grey } of kind.isSpeck ? kind.speck : set.parts) {
      mesh.setMatrixAt(set.count, node.matrixWorld);
      mesh.setColorAt(set.count, tint.setRGB(1, 1, 1).lerp(grey, age * 0.75).multiplyScalar(shade));
    }
    set.count += 1;
  }

  return {
    group, update,
    // Whether someone walks among them.
    // Where a car is: { x, y, yaw }, or null.
    set car(at) { car = at && { x: at.x, y: at.y, sin: Math.sin(at.yaw), cos: Math.cos(at.yaw) }; },
    set closer(on) { closer = on; if (on && !coats) makeCoats(); },
    // Too small to be seen in the water.
    specks: () => Object.values(kinds).filter((kind) => kind.isSpeck).flatMap((kind) => kind.speck.map(({ mesh }) => mesh)),
    dispose() {
      for (const { mesh } of Object.values(kinds).flatMap((kind) => kind.speck ?? [])) { mesh.dispose(); mesh.geometry.dispose(); }
      for (const { fine } of Object.values(kinds)) if (fine) { for (const { mesh } of fine.parts) { mesh.dispose(); mesh.geometry.dispose(); } }
      for (const { mesh, full } of Object.values(kinds).flatMap((kind) => kind.parts)) {
        mesh.dispose(); mesh.geometry.dispose(); full.dispose(); mesh.material.dispose();
      }
    },
    // How tall and long a grown one stands.
    bodyOf: (speciesId) => bodies[speciesId],
    positionOf: (id) => seen.get(id)?.position ?? null,
    markerHeight: (id) => seen.get(id)?.markerAt ?? 0, entries: () => seen.entries(), walkers: () => seen.values() };
}
