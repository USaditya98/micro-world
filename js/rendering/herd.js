import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { biomeOf } from '../data/biomes.js';
import { SPECIES } from '../data/species.js';
import { bodyOf } from '../simulation/soil.js';
import { isInside } from '../simulation/nests.js';
import { isAdult } from '../simulation/organism.js';
import { natureOf, oldness } from '../simulation/traits.js';
import { cellAt, isIce, isWet } from '../world/grid.js';
import { bodyOf as shapeOf, createTroop, STILL } from './bodies.js';
import { HEREDITY } from '../data/traits.js';
import { FOREST } from '../data/trees.js';
import { perchOf } from './trees.js';
import { surfaceHeight } from './terrain.js';
import { waterUniforms } from './water-light.js';
import { PRINTS } from './tracks.js';
import { graphics } from '../core/graphics.js';
import { coatOf } from './coats.js';
import { stepApart } from '../core/apart.js';

// Animals lower than this many dots on the screen get a simpler shape, by how much detail
// is wanted. Those lower than SPECK all stand the same way, without a shadow or reflection.
const PLAIN_BELOW = [90, 48, 26], SPECK = 13;
// Animals this far out of sight are not drawn. Their shadows and reflections may still show.
const OUT_OF_SIGHT = 5;

// On a walk, animals taller than this many dots get their finest skin, with hair that stands up.
// The nearest so many of each kind, and with how many layers of hair, by how much detail is wanted.
const FURRED_FROM = 72, FURRED = [3, 5, 8], HAIRS = [3, 6, 10];
// How long each picture may take to work on new skins, in milliseconds.
const SEWING = [2, 3, 4];
// Up to this near, in squares, an animal gets its finest body, by how much detail is wanted.
const FINEST = [14, 30, 30];

// Half the length and width of a car that they keep clear of.
const CAR = { long: 1.75, wide: 0.78 };
// The same for someone on foot. Animals narrower than SLIGHT, by half, do not get in anyone's way.
const PERSON = { long: 0.15, wide: 0.17 }, SLIGHT = 0.13;

// Climbers go up a tree beside them for these, and how quickly.
const UP_FOR = new Set(['rest', 'sleep', 'eat', 'idle', 'alert', 'stare', 'warn', 'nurse', 'hide']), CLIMBS = 2.4;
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
const LOOKS = { alert: 'idle', stare: 'idle', warn: 'idle', leave: 'idle', sleep: 'rest', hide: 'rest', nurse: 'eat', build: 'eat', guard: 'hunt', swim: 'idle' };

// They turn to whoever is walking by.
const WATCHES = new Set(['alert', 'stare', 'warn']);

// Draws every animal. Each species has one body that is posed for each animal in turn. All of a kind
// are drawn at once, so draw calls do not grow with numbers.
// onRun is told where a running animal's feet come down.
export function createHerd(world, tracks, { onRun, heightAt = surfaceHeight }) {
  const group = new THREE.Group();
  const kinds = {}, bodies = {};
  // Only the animals of the place that is shown.
  for (const id of biomeOf(world).animals) {
    const body = shapeOf(id);
    bodies[id] = { high: body.high, long: body.long, wide: body.wide };
    // Room for the living plus bodies that are still decomposing.
    const troop = createTroop(body, { capacity: SPECIES[id].maxPopulation * 2, weather: true });
    group.add(troop.mesh);
    kinds[id] = { id, body, model: body.model, troop, near: Infinity, isPlain: true, isSpeck: false, fine: null, furred: [] };
  }

  let closer = false, nobody = null;
  // Gets the shaders for fur ready at the start of a walk, so that no animal has to wait for them.
  function readyCoats() {
    const nothing = new THREE.BufferGeometry(), poses = { value: null };
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['hair', 4], ['bones', 4], ['shares', 4]]) nothing.setAttribute(name, new THREE.Float32BufferAttribute([], size));
    nobody = [0, HAIRS[graphics.values.detail]].map((layers) => {
      const mesh = new THREE.InstancedMesh(nothing, coatOf('fur', poses, { weather: true, layers }), 1);
      mesh.receiveShadow = true;
      // There is nothing to see of it, but drawing it makes the shader ready before anyone looks.
      mesh.frustumCulled = false;
      group.add(mesh);
      return mesh;
    });
  }
  // Skins are made a little at a time, for the nearest animals first, so that nothing stutters.
  function sewSkins() {
    let next = null, detail = 0;
    for (const kind of Object.values(kinds)) {
      if (kind.near === Infinity) continue;
      const wants = !kind.isPlain && !kind.body.ready(1) ? 1 : closer && kind.near < FINEST[graphics.values.detail] && !kind.body.ready(2) ? 2 : 0;
      if (wants && (!next || wants < detail || (wants === detail && kind.near < next.near))) { next = kind; detail = wants; }
    }
    next?.body.sew(detail, performance.now() + SEWING[graphics.values.detail]);
  }
  function furOf(kind) {
    const layers = HAIRS[graphics.values.detail];
    if (kind.fine && kind.fine.wanted !== layers) { kind.fine.dispose(); group.remove(...kind.fine.meshes); kind.fine = null; }
    if (!closer || kind.fine || !kind.body.ready(2) || kind.near > FINEST[graphics.values.detail]) return;
    kind.fine = createTroop(kind.body, { detail: 2, capacity: FURRED.at(-1), weather: true, layers, receive: true });
    kind.fine.wanted = layers;
    group.add(...kind.fine.meshes);
  }

  const seen = new Map();
  // The way of each animal in the hour that is shown, while the next one is already being worked out.
  const trails = new Map();
  function turn(world) {
    trails.clear();
    for (const { id, trail } of world.organisms) trails.set(id, trail);
  }
  let frame = 0, last = 0, sharp = 1;

  // Each kind is drawn as finely as its nearest animal needed a moment ago.
  function refine(kind, dots) {
    const tall = (kind.model.markerAt * 0.8 * dots) / Math.max(1, kind.near), below = PLAIN_BELOW[graphics.values.detail];
    kind.isPlain = tall < below * (kind.isPlain ? 1.15 : 1);
    kind.isSpeck = tall < SPECK * (kind.isSpeck ? 1.15 : 1);
    kind.troop.mesh.geometry = kind.body.skin(!kind.isPlain && kind.body.ready(1) ? 1 : 0);
    kind.troop.mesh.castShadow = !kind.isSpeck;
  }

  // Where the animal that is being placed stands.
  const root = new THREE.Object3D();
  root.rotation.order = 'YXZ';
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
    const dt = Math.max(0, Math.min(0.1, time - last));
    last = time;
    if (dt > 0) makeRoom(world, dt);
    sewSkins();
    for (const kind of Object.values(kinds)) {
      if (kind.near < Infinity) refine(kind, dots);
      furOf(kind);
      // The nearest of a moment ago get the fur.
      kind.furred.sort((a, b) => a.far - b.far).forEach((entry, i) => { entry.furred = i < FURRED[graphics.values.detail]; });
      kind.furred = [];
      kind.troop.count = 0;
      if (kind.fine) kind.fine.count = 0;
      kind.near = Infinity;
    }
    for (const animal of world.organisms) {
      const kind = kinds[animal.speciesId];
      if (!kind) continue;
      if (kind.troop.count < kind.troop.capacity) place(world, animal, kind, progress, time, dt);
    }
    for (const { troop, fine } of Object.values(kinds)) {
      troop.send();
      fine?.send();
    }
    for (const [id, entry] of seen) if (entry.frame !== frame) seen.delete(id);
  }

  // Those that stand in each other step apart.
  function makeRoom(world, dt) {
    const standing = [];
    for (const animal of world.organisms) {
      const entry = seen.get(animal.id);
      if (!entry || entry.x === null) continue;
      const { swims, flies } = SPECIES[animal.speciesId];
      if (!animal.alive || entry.lift > 0.4 || (flies && !swims) || isInside(world, animal)) { entry.aside = null; continue; }
      entry.half = halfOf(animal);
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
  let car = null, person = null, things = [];
  function stepAside(entry, x, y, wide, it = car, size = CAR, long = wide) {
    const dx = x - it.x, dy = y - it.y, along = Math.abs(dx * it.sin - dy * it.cos), side = dx * it.cos + dy * it.sin;
    const near = Math.min(1, Math.max(0, (size.long + long + 0.9 - along) / 0.9)), room = size.wide + wide;
    if (!near || Math.abs(side) >= room) { entry.side = 0; return 0; }
    entry.side ||= side < 0 ? -1 : 1;
    return (entry.side * room - side) * near * near * (3 - 2 * near);
  }

  // Half the length and width of the ground an animal takes up.
  function halfOf(animal) {
    const { long, wide } = bodies[animal.speciesId], grown = (kinds[animal.speciesId].model.size ?? 1) * (0.45 + 0.55 * Math.min(1, animal.age / SPECIES[animal.speciesId].maturity));
    return { long: Math.max(0.12, Math.min(1.6, long) * 0.42 * grown), wide: Math.max(0.1, wide * 0.5 * grown) };
  }
  // The animal that stands where someone on foot wants to go, if any. from: where they are, as whoever
  // is too close already may always step back.
  function inTheWay(x, y, from) {
    for (const [id, entry] of seen) {
      if (entry.frame !== frame || !entry.solid || Math.abs(entry.x - x) > 2.5 || Math.abs(entry.y - y) > 2.5) continue;
      const sin = Math.sin(entry.heading), cos = Math.cos(entry.heading);
      const deep = (at) => { const dx = at.x - entry.x, dy = at.y - entry.y; return Math.hypot((dx * sin + dy * cos) / (entry.solid.long + PERSON.long), (dx * cos - dy * sin) / (entry.solid.wide + PERSON.wide)); };
      const now = deep({ x, y });
      if (now < 1 && now < deep(from)) return id;
    }
    return null;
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

    const trail = trails.get(animal.id) ?? animal.trail;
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
    // Around a tent or a canoe that stands in the way.
    if (things.length && !up && moving && !(entry.lift > 0.5) && !(entry.does?.fly > 0.3)) for (const thing of things) {
      if (Math.abs(goalX - thing.x) > 3 || Math.abs(goalY - thing.y) > 3) continue;
      const far = Math.hypot(b.x - a.x, b.y - a.y), half = halfOf(animal);
      if (!far) continue;
      const it = { x: thing.x, y: thing.y, sin: (b.x - a.x) / far, cos: -(b.y - a.y) / far }, much = stepAside(entry, goalX, goalY, half.wide, it, { long: thing.r, wide: thing.r }, half.long);
      goalX += much * it.cos;
      goalY += much * it.sin;
    }
    entry.solid = null;
    if (person && !(entry.lift > 0.5) && !(entry.does?.fly > 0.3) && !isInside(world, animal)) {
      const half = halfOf(animal);
      if (half.wide >= SLIGHT) {
        entry.solid = half;
        // Walks around someone who stands in its way, and stays beside them where it stops.
        if (moving && animal.alive) {
          const far = Math.hypot(b.x - a.x, b.y - a.y);
          if (far) {
            const it = { x: person.x, y: person.y, sin: (b.x - a.x) / far, cos: -(b.y - a.y) / far }, much = stepAside(entry, goalX, goalY, half.wide, it, PERSON, half.long);
            entry.yields = { x: much * it.cos, y: much * it.sin };
          }
        }
        if (entry.yields) { goalX += entry.yields.x; goalY += entry.yields.y; }
      }
    } else entry.yields = null;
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
    if (WATCHES.has(animal.state) && animal.alive && world.walker && !moving && dt > 0) {
      const at = person ?? car ?? { x: world.walker.x + 0.5, y: world.walker.y + 0.5 }, turn = Math.atan2(at.x - x, at.y - y) - entry.heading;
      // Not into someone who stands right beside it.
      if (!entry.solid || Math.hypot(at.x - x, at.y - y) > entry.solid.long + PERSON.long) entry.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * (animal.state === 'alert' ? 5 : 3)));
    }

    // Out of sight below ground.
    if (!moving && animal.alive && isInside(world, animal)) {
      entry.tread = 0;
      entry.position.set(x - world.size / 2, surfaceHeight(world, x, y), y - world.size / 2);
      entry.markerAt = 0.7;
      return;
    }

    const { model, body } = kind;
    const grown = Math.min(1, animal.age / SPECIES[animal.speciesId].maturity);
    let ground = heightAt(world, x, y);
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
    // No two are quite the same size, and the young are small.
    const share = (0.45 + 0.55 * grown) * (1 + (entry.nature.size - 0.5) * 2 * HEREDITY.size);
    // How far it is into each thing it does. Changes take a moment.
    const state = LOOKS[animal.state] ?? animal.state;
    const still = state === 'eat' || state === 'drink';
    const walks = Math.min(1, Math.max(0, (entry.pace - 0.1) / 0.6));
    const now = { walk: walks, trot: Math.min(1, Math.max(0, (entry.pace * model.cadence) / share - 0.9)), run: running ? 1 : 0, sleep: animal.state === 'sleep' ? 1 : 0, fly: flying ? 1 : gliding, rest: state === 'rest' && !moving ? 1 : 0, down: still && !moving ? 1 : 0, eat: state === 'eat' && !moving ? 1 : 0, stalk: state === 'stalk' ? 1 : animal.state === 'stare' ? 0.7 : state === 'hunt' ? 0.4 : 0, warn: animal.state === 'warn' && !moving ? 1 : 0 };
    if (!animal.alive) for (const key of Object.keys(now)) now[key] = 0;
    entry.does ??= now;
    const change = 1 - Math.exp(-dt * CHANGES * quick);
    for (const key of Object.keys(now)) entry.does[key] += (now[key] - entry.does[key]) * change;
    const { does } = entry;
    // Short legs take more steps.
    entry.gait += (went * model.cadence * (1 - does.run * 0.25)) / share;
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
    // The old are a little thinner.
    const age = oldness(animal), size = model.size * share * left;
    root.scale.set(size * (1 - age * 0.12), size * (1 - age * 0.04), size);
    root.updateMatrix();
    const far = Math.max(0.5, eye.distanceTo(entry.position)), clock = time + entry.phase;
    if (closer && (model.markerAt * 0.8 * grown * sharp) / far > FURRED_FROM * (entry.furred ? 0.9 : 1)) { entry.far = far; kind.furred.push(entry); } else entry.furred = false;
    const shade = 1 + (entry.nature.shade - 0.5) * 2 * HEREDITY.shade, { fine } = kind;
    if (kind.isSpeck) { kind.troop.add(root.matrix, shade, age, true); return; }
    const antlered = animal.sex === 'male' && isAdult(animal) ? Math.min(1, 0.35 + 0.65 * (animal.age / SPECIES[animal.speciesId].maturity - 1)) : 0;
    // The dead lie with their legs a little bent, as they fell.
    model.pose(animal.alive ? { ...does, gait: entry.gait, antlered, time: clock } : { ...STILL, walk: 0.45, gait: 0.1 + entry.phase * 0.02, antlered, time: 1 });
    body.shut(!animal.alive ? 1 : Math.max(does.sleep * does.rest, (clock * 0.21) % 1 > 0.982 ? 1 : 0));
    model.root.updateMatrixWorld(true);
    (entry.furred && fine && fine.count < fine.capacity ? fine : kind.troop).add(root.matrix, shade, age);
  }

  return {
    group, update, turn,
    // Whether someone walks among them.
    // Where a car is: { x, y, yaw }, or null.
    set person(at) { person = at; }, inTheWay,
    // What else they walk around: { x, y, r } of each.
    set things(list) { things = list; },
    set car(at) { car = at && { x: at.x, y: at.y, sin: Math.sin(at.yaw), cos: Math.cos(at.yaw) }; },
    set closer(on) { closer = on; if (on && !nobody) readyCoats(); },
    // Too small to be seen in the water.
    specks: () => Object.values(kinds).filter((kind) => kind.isSpeck).map(({ troop }) => troop.mesh),
    dispose() {
      for (const { troop, fine } of Object.values(kinds)) { troop.dispose(); fine?.dispose(); }
      for (const mesh of nobody ?? []) { mesh.dispose(); mesh.material.dispose(); }
    },
    // How tall and long a grown one stands.
    bodyOf: (speciesId) => bodies[speciesId],
    positionOf: (id) => seen.get(id)?.position ?? null,
    markerHeight: (id) => seen.get(id)?.markerAt ?? 0, entries: () => seen.entries(), walkers: () => seen.values() };
}
