import * as THREE from 'three';
import { SPECIES } from '../data/species.js';
import { coatOf, shadeOf } from './coats.js';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';
import { createPoses, rigOf, sew, skinOf } from './skin.js';

// The body of each kind of animal, made once and shared by everything that shows animals: the
// living world, the walk, and Explore Animals.
const bodies = new Map();
export const STILL = { walk: 0, trot: 0, run: 0, fly: 0, rest: 0, sleep: 0, down: 0, eat: 0, stalk: 0, warn: 0, gait: 0, antlered: 1, time: 0 };

export function bodyOf(id) {
  let body = bodies.get(id);
  if (body) return body;
  const model = (MODELS[id] ?? NATIVE_MODELS[id])(), box = new THREE.Box3();
  model.root.updateMatrixWorld(true);
  model.root.traverse(({ userData, matrixWorld }) => {
    if (!userData.geometry) return;
    userData.geometry.computeBoundingBox();
    box.union(userData.geometry.boundingBox.clone().applyMatrix4(matrixWorld));
  });
  const { x, y, z } = box.getSize(new THREE.Vector3()), skins = [], work = [];
  body = {
    id, model, rig: rigOf(model), coat: model.coat ?? (SPECIES[id].flies ? 'feather' : 'fur'),
    high: box.max.y - Math.min(0, box.min.y), long: Math.max(x, z), wide: Math.min(x, z), tall: y,
    // detail: see FINE in skin.js.
    skin: (detail) => (skins[detail] ??= skinOf(body.rig, detail)),
    ready: (detail) => Boolean(skins[detail]),
    // Works on a skin for so many milliseconds. Tells whether it is finished.
    sew(detail, until) {
      work[detail] ??= sew(body.rig, detail);
      while (!skins[detail] && performance.now() < until) {
        const { done, value } = work[detail].next();
        if (done) { skins[detail] = value; work[detail] = null; }
      }
      return Boolean(skins[detail]);
    },
    // Eyes that close for sleep, and to blink.
    shut(closed) { for (const eyes of body.rig.eyes) eyes.scale.x = 1 - 0.34 * closed; },
  };
  bodies.set(id, body);
  return body;
}

// How much room a body takes in the pose that it has now.
export function roomOf(body, out = new THREE.Box3()) {
  body.model.root.updateMatrixWorld(true);
  out.makeEmpty();
  for (const holder of body.rig.holders) if (holder.userData.geometry.boundingBox) out.union(piece.copy(holder.userData.geometry.boundingBox).applyMatrix4(holder.matrixWorld));
  return out;
}
const piece = new THREE.Box3();

// One animal, to be put anywhere: its meshes hang on group. pose moves it.
export function createOne(id, look) {
  const body = bodyOf(id), troop = createTroop(body, { ...look, capacity: 1 }), group = new THREE.Group(), here = new THREE.Matrix4();
  group.add(...troop.meshes);
  const one = {
    body, group, meshes: troop.meshes,
    pose(does, shut = 0) {
      body.model.pose({ ...STILL, ...does });
      body.shut(shut);
      body.model.root.updateMatrixWorld(true);
      troop.count = 0;
      troop.add(here);
      troop.send();
    },
    dispose: troop.dispose,
  };
  one.pose({});
  return one;
}

// So many animals of one kind that are drawn together, each in its own pose.
// layers: how many layers of hair stand on them, for those right in front of someone.
export function createTroop(body, { detail = 0, capacity = 1, weather = false, layers = 0, shadows = true, receive = false } = {}) {
  const poses = createPoses(body.rig, Math.min(capacity, 8)), skin = body.skin(detail);
  const mesh = new THREE.InstancedMesh(skin, coatOf(body.coat, poses.uniform, { weather }), capacity);
  mesh.customDepthMaterial = shadeOf(poses.uniform);
  mesh.castShadow = shadows;
  mesh.receiveShadow = receive;
  mesh.frustumCulled = false;
  const meshes = [mesh];
  if (layers && body.coat === 'fur' && body.model.fur) {
    const hairs = new THREE.InstancedMesh(skin, coatOf('fur', poses.uniform, { weather, layers, length: body.model.fur }), 1);
    // All layers of one animal stand in the same place.
    hairs.instanceMatrix = new THREE.InstancedBufferAttribute(mesh.instanceMatrix.array, 16, false, layers);
    hairs.receiveShadow = receive;
    hairs.frustumCulled = false;
    meshes.push(hairs);
  }
  return {
    mesh, meshes, poses, capacity, layers: meshes.length > 1 ? layers : 0, count: 0,
    // Takes the pose that the body has now, for one more animal at this place.
    add(place, shade = 1, grey = 0, still = false) {
      mesh.setMatrixAt(this.count, place);
      if (still) poses.still(this.count, shade, grey); else poses.keep(this.count, shade, grey);
      this.count += 1;
    },
    // Sends them all to be drawn.
    send() {
      const { count } = this;
      poses.send();
      meshes.forEach((one, i) => {
        one.count = i ? count * layers : count;
        one.visible = count > 0;
        one.instanceMatrix.needsUpdate = true;
      });
    },
    dispose() {
      for (const one of meshes) { one.dispose(); one.geometry.dispose(); one.material.dispose(); }
      mesh.customDepthMaterial.dispose();
      poses.dispose();
    },
  };
}
