import * as THREE from 'three';
import { surfaceHeight } from './terrain.js';

const MOST = 130; // Cells drawn burning at once.
const TONGUES = 4;
const COLOURS = ['#ff8a1e', '#ffb52e', '#f2571a', '#ffd75e'].map((hex) => new THREE.Color(hex));

// Low flames over every burning cell, taller on trees, with one light for the whole fire.
export function createFlames() {
  const group = new THREE.Group();
  const cone = new THREE.ConeGeometry(0.17, 1, 5, 1, true).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide, fog: false }), MOST * TONGUES);
  mesh.frustumCulled = false;
  mesh.count = 0;
  for (let i = 0; i < MOST * TONGUES; i++) mesh.setColorAt(i, COLOURS[(i * 7) % COLOURS.length]);
  // Always there, because a light that is added, taken away or hidden rebuilds every material.
  const light = new THREE.PointLight('#ff8a3a', 0, 26, 1.4);
  group.add(mesh, light);
  const at = new THREE.Object3D();
  let places = [], glow = 0, camp = null, middle = null, hidden = false, hearth = null;

  // Every hour. trees gives the height of a tree at a cell, as it is drawn.
  function update(world) {
    const half = world.size / 2;
    places = (world.fire?.cells ?? []).slice(0, MOST).map(([i, left]) => {
      const x = i % world.size + 0.5, y = Math.floor(i / world.size) + 0.5, { tree } = world.cells[i];
      return { i, x: x - half, y: surfaceHeight(world, x, y), z: y - half, tall: tree?.growth > 0 ? 0.7 + tree.growth * 3.4 : 0.55, left, height: tree?.growth > 0 ? 0.5 + tree.growth * 4 : 0.4 };
    });
    if (!places.length) return;
    middle = new THREE.Vector3();
    for (const p of places) middle.add(at.position.set(p.x, p.y + 1.6, p.z));
    middle.divideScalar(places.length);
  }

  function animate(time, dt, still, night) {
    // Whoever walks sees their own campfire by the same light.
    const wanted = camp ? camp.much * (1.1 + 5.4 * night) : places.length ? (8 + Math.min(34, places.length * 1.6)) * (0.35 + 0.65 * night) : hearth ? 0.8 + 9 * night : 0;
    const lamp = camp ?? (places.length || !hearth ? middle : hearth);
    if (lamp) light.position.set(lamp.x, lamp.y + (lamp === hearth ? 0.7 : 0), lamp.z);
    const burning = hearth ? [...places.slice(0, MOST - 1), hearth] : places;
    glow += (wanted - glow) * Math.min(1, dt * 3);
    light.intensity = hidden ? 0 : still ? glow : glow * (0.88 + 0.12 * Math.sin(time * 11) * Math.sin(time * 7.3));
    mesh.count = burning.length * TONGUES;
    mesh.visible = !hidden && mesh.count > 0;
    burning.forEach((p, n) => {
      for (let k = 0; k < TONGUES; k++) {
        const own = p.i * 1.7 + k * 2.4, t = still ? own : time * (5 + (k % 3)) + own;
        const lick = 0.72 + 0.28 * Math.sin(t) + 0.14 * Math.sin(t * 2.7);
        const away = 0.12 + 0.2 * (((p.i * 13 + k * 29) % 17) / 17);
        at.position.set(p.x + Math.cos(own * 5) * away, p.y - 0.03 + (p.tall > 0.8 && k > 1 ? p.tall * 0.35 : 0), p.z + Math.sin(own * 5) * away);
        at.rotation.set(Math.sin(t * 0.6) * 0.16, own, 0.12 + Math.cos(t * 0.5) * 0.14);
        const width = (0.75 + Math.min(p.tall, 2.4) * 0.35) * (0.9 + 0.1 * Math.sin(t * 1.3));
        at.scale.set(width, p.tall * lick * (0.65 + 0.35 * ((k * 5 + p.i) % 4) / 3), width);
        at.updateMatrix();
        mesh.setMatrixAt(n * TONGUES + k, at.matrix);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  // at: { x, y, z, much } of a campfire, or null.
  return { group, update, animate, smoking: () => places, set camp(at) { camp = at; },
    // The fire in the middle of a village, or null.
    set hearth(at) { hearth = at && { i: 7, tall: 0.62, ...at }; },
    set hidden(on) {
      hidden = on;
      if (on) { mesh.visible = false; light.intensity = 0; }
    } };
}
