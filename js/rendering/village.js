import * as THREE from 'three';
import { BUILDINGS } from '../data/village.js';
import { BUILT, cellAt } from '../world/grid.js';
import { cellsOf } from '../world/site.js';
import { ARCH, bridge, CHIMNEYS, deckOf, HIGH, joinUp, MILL, MODELS, sails, scaffold, stalks, wheel } from './houses.js';
import { masonry, masonryShade, villageUniforms } from './masonry.js';
import { surfaceHeight } from './terrain.js';
import { createVillagers } from './villagers.js';

// Draws the village: its buildings, the people, and where a new building would stand.
const MOST = 48, UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
// Cottages come in two shapes.
const modelOf = ({ kind, id }) => (kind === 'cottage' && Number(String(id ?? '').split('_')[1]) % 2 ? 'cottage2' : kind);
// How high the deck of a bridge is over its banks, for someone at a place on it.
const spanOf = (b) => { const long = b.turn % 2 ? b.w : b.d; return { long, whole: long + ARCH.over * 2 }; };

export function createVillageView() {
  const group = new THREE.Group(), material = masonry(), depth = masonryShade(), villagers = createVillagers();
  const meshes = new Map(), entries = [], place = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), more = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  let world = null, spun = 0, rolled = 0, drawn = '';
  group.add(villagers.group);

  function meshOf(name, make) {
    if (meshes.has(name)) return meshes.get(name);
    const shape = make();
    shape.setAttribute('state', new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4));
    const mesh = new THREE.InstancedMesh(shape, material, MOST);
    Object.assign(mesh, { count: 0, castShadow: true, receiveShadow: true, frustumCulled: false, customDepthMaterial: depth });
    meshes.set(name, mesh);
    group.add(mesh);
    return mesh;
  }
  const shaped = (name) => meshOf(name, () => joinUp(MODELS[name]()));

  const middleOf = (b, size) => [b.x + b.w / 2 - size / 2, b.y + b.d / 2 - size / 2];
  const groundAt = (b) => {
    if (b.kind === 'bridge') { const ends = b.turn % 2 ? [[b.x - 0.4, b.y + 1], [b.x + b.w + 0.4, b.y + 1]] : [[b.x + 1, b.y - 0.4], [b.x + 1, b.y + b.d + 0.4]]; return Math.max(...ends.map(([x, y]) => surfaceHeight(world, x, y))); }
    return surfaceHeight(world, b.x + b.w / 2, b.y + b.d / 2);
  };
  function set(mesh, state) {
    const n = mesh.count;
    if (n >= MOST) return -1;
    mesh.setMatrixAt(n, place.compose(at, turn, one));
    mesh.geometry.attributes.state.setXYZW(n, ...state);
    mesh.count += 1;
    return n;
  }
  const growthOf = (b) => (b.grown === undefined ? 0 : Math.min(1, b.grown));

  // After every hour, and whenever something is built.
  function refresh() {
    entries.length = 0;
    for (const mesh of meshes.values()) mesh.count = 0;
    const { village } = world;
    if (village) for (const b of village.buildings) {
      const [x, z] = middleOf(b, world.size), high = groundAt(b), name = modelOf(b), done = b.built >= 1, lit = b.kind === 'church' || village.people.some(({ inside, home }) => inside === b.id || (home === b.id && world.clock.hour >= 17 && world.clock.hour < 23)) ? 1 : 0;
      at.set(x, high, z);
      turn.setFromAxisAngle(UP, (-b.turn * Math.PI) / 2);
      const entry = { b, name, x, high, z };
      if (b.kind === 'bridge') { const { long } = spanOf(b); set(meshOf(`bridge${long}`, () => joinUp(bridge(long))), [b.built, 0, 0, 0]); entries.push(entry); continue; }
      const state = [Math.max(0.05, b.built), lit, growthOf(b), Number(String(b.id).split('_')[1] ?? 0) % 4];
      set(shaped(name), state);
      if (b.kind === 'wheat') set(meshOf('stalks', stalks), state);
      if (!done && b.w === 3 && b.d === 3) set(meshOf('scaffold', () => joinUp(scaffold())), [1, 0, 0, 0]);
      if (done && MILLS[b.kind]) entry.turns = [MILLS[b.kind], set(meshOf(b.kind === 'windmill' ? 'sails' : 'wheel', () => joinUp(b.kind === 'windmill' ? sails() : wheel())), [1, 0, 0, 0])];
      entries.push(entry);
    }
    for (const mesh of meshes.values()) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.state.needsUpdate = true; }
    drawn = signature();
  }
  const MILLS = { windmill: MILL.hub, watermill: MILL.wheel };
  const signature = () => (world?.village ? world.village.buildings.map((b) => `${b.id}${Math.floor(b.built * 10)}`).join() : '');

  // The deck of a bridge, or the ground.
  function heightAt(x, y) {
    const ground = surfaceHeight(world, x, y);
    if (!world.village) return ground;
    const cell = cellAt(world, Math.floor(x), Math.floor(y));
    if (cell && cell.type !== 'water' && cell.built !== BUILT.bridge && !nearBridge(x, y)) return ground;
    for (const { b, high } of entries) {
      if (b.kind !== 'bridge' || b.built < 1) continue;
      const { whole } = spanOf(b), flat = b.turn % 2, along = flat ? x - (b.x - ARCH.over) : y - (b.y - ARCH.over), side = flat ? y - b.y - 1 : x - b.x - 1;
      if (along < 0 || along > whole || Math.abs(side) > 1.05) continue;
      return Math.max(ground, high + deckOf(along / whole) + 0.045);
    }
    return ground;
  }
  const nearBridge = (x, y) => entries.some(({ b }) => b.kind === 'bridge' && x > b.x - 1 && y > b.y - 1 && x < b.x + b.w + 1 && y < b.y + b.d + 1);

  // Where a building would stand: a grid on the ground, and a pale picture of it.
  const grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.95 }));
  const bed = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  const ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, roughness: 1 }));
  for (const thing of [grid, bed, ghost]) { Object.assign(thing, { visible: false, frustumCulled: false, renderOrder: 5 }); group.add(thing); }
  const shapes = new Map();
  let laid = '';
  function showSite(site, ok = true) {
    for (const thing of [grid, bed, ghost]) thing.visible = Boolean(site);
    if (!site) { laid = ''; return; }
    const key = `${site.kind}${site.x},${site.y},${site.w},${site.d},${site.turn},${ok},${world.shaped ?? 0}`;
    if (key === laid) return;
    laid = key;
    const size = world.size, half = size / 2, lines = [], faces = [], ring = 2, point = (x, y) => [x - half, Math.max(-0.02, surfaceHeight(world, x, y)) + 0.07, y - half];
    for (let j = site.y - ring; j <= site.y + site.d + ring; j++) for (let i = site.x - ring; i <= site.x + site.w + ring; i++) {
      if (i < site.x + site.w + ring) lines.push(...point(i, j), ...point(i + 1, j));
      if (j < site.y + site.d + ring) lines.push(...point(i, j), ...point(i, j + 1));
    }
    for (const { x, y } of cellsOf(site)) faces.push(...point(x, y), ...point(x, y + 1), ...point(x + 1, y), ...point(x + 1, y), ...point(x, y + 1), ...point(x + 1, y + 1));
    for (const [thing, list] of [[grid, lines], [bed, faces]]) { thing.geometry.dispose(); thing.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); thing.material.color.set(ok ? '#ffd23f' : '#ff5a3c'); }
    const { long } = spanOf(site), name = site.kind === 'bridge' ? `bridge${long}` : site.kind;
    if (!shapes.has(name)) shapes.set(name, joinUp(site.kind === 'bridge' ? bridge(long) : MODELS[name]()));
    ghost.geometry = shapes.get(name);
    const [x, z] = middleOf(site, size);
    ghost.position.set(x, groundAt(site), z);
    ghost.rotation.y = (-site.turn * Math.PI) / 2;
    ghost.material.color.set(ok ? '#ffffff' : '#ff9a86');
  }

  return {
    group,
    villagers,
    showSite,
    heightAt,
    setWorld(next) { world = next; villagers.reset(); showSite(null); refresh(); villagers.turn(world); },
    refresh,
    // Draws again only when something was built since.
    follow() { if (signature() !== drawn) refresh(); },
    turn: () => villagers.turn(world),
    update(progress, time, dt, { night, wind, snow, still }) {
      if (!world?.village) { villagers.update({ size: world?.size ?? 1 }, 0, 0, 0, null); return; }
      villageUniforms.evening.value = night;
      villageUniforms.snowed.value = Math.min(1, snow * 1.6);
      villageUniforms.breeze.value = still ? 0 : 0.35 + wind;
      villageUniforms.moment.value = time;
      villagers.update(world, progress, time, dt, heightAt);
      if (!still) { spun += dt * (0.25 + wind * 1.7); rolled += dt * 0.8; }
      for (const { b, x, high, z, turns } of entries) {
        if (!turns || turns[1] < 0) continue;
        const [[hx, hy, hz], n] = turns, mill = b.kind === 'windmill', mesh = meshes.get(mill ? 'sails' : 'wheel');
        turn.setFromAxisAngle(UP, (-b.turn * Math.PI) / 2);
        at.set(hx, hy, hz).applyQuaternion(turn);
        at.x += x; at.y += high; at.z += z;
        mesh.setMatrixAt(n, place.compose(at, turn.multiply(more.setFromAxisAngle(mill ? Z : X, mill ? spun : rolled)), one));
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    // Where smoke rises now: from homes with someone in them or when it is cold.
    chimneys(cold) {
      const list = [];
      for (const { b, name, x, high, z } of entries) {
        if (b.built < 1 || !CHIMNEYS[name]) continue;
        const [cx, cy, cz] = CHIMNEYS[name], { hour } = world.clock;
        if (!(cold || (hour >= 6 && hour < 9) || (hour >= 11 && hour < 14) || (hour >= 17 && hour < 22) || Number(b.id.split('_')[1]) % 3 === 0)) continue;
        at.set(cx, cy, cz).applyAxisAngle(UP, (-b.turn * Math.PI) / 2);
        list.push({ x: x + at.x, y: high + at.y, z: z + at.z });
      }
      return list;
    },
    // The village fire, for its flames.
    fire() {
      const entry = entries.find(({ b }) => b.kind === 'hearth');
      if (!entry) return null;
      at.set(0, 0.1, 0.62).applyAxisAngle(UP, (-entry.b.turn * Math.PI) / 2);
      return { x: entry.x + at.x, y: entry.high + at.y, z: entry.z + at.z };
    },
    // Buildings that a walker cannot pass, as circles in squares.
    blocks() {
      return entries.flatMap(({ b }) => (b.kind === 'bridge' || (BUILDINGS[b.kind].open && b.kind !== 'hearth') ? [] : [...cellsOf(b)].map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5, r: 0.5 }))));
    },
    markerHeight: (b) => (HIGH[modelOf(b)] ?? 1.5) + 0.5,
    meshes: () => [...meshes.values()],
  };
}
