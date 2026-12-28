import * as THREE from 'three';

const JOINTS = 14;
const FORKS = 3;
const SECONDS = 0.5;
const SKY = 34;

// Lightning strikes beyond the land. One bolt is drawn again and again, with a
// new shape each time.
export function createLightning() {
  const strips = 1 + FORKS;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(strips * JOINTS * 6 * 3), 3);
  geometry.setAttribute('position', position);
  const material = new THREE.MeshBasicMaterial({ color: '#f3f0ff', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  let left = 0;
  let next = 5;
  // A tree that was struck, where the next bolt comes down.
  let aimed = null;
  const across = new THREE.Vector3();

  function shape(camera, middle, radius) {
    // Behind the land as seen now, a little to one side.
    const facing = Math.atan2(middle.z - camera.position.z, middle.x - camera.position.x) + (Math.random() - 0.5) * 1.1;
    const away = radius * (1.15 + Math.random() * 0.9);
    const x = aimed?.x ?? middle.x + Math.cos(facing) * away, z = aimed?.z ?? middle.z + Math.sin(facing) * away;
    const foot = aimed?.y ?? -4;
    across.set(-Math.sin(facing), 0, Math.cos(facing));
    let v = 0;
    const strip = (from, joints, step, lean, width) => {
      const path = [from];
      for (let i = 1; i <= joints; i++) {
        const last = path[i - 1];
        path.push([last[0] + (Math.random() - 0.5) * 2.4 + lean, last[1] - step]);
      }
      if (aimed && joints === JOINTS) path.forEach((at, i) => { if (i < joints) at[0] -= (path[joints][0] * i) / joints; });
      if (aimed && joints === JOINTS) path[joints][0] = 0;
      for (let i = 0; i < JOINTS; i++) {
        const [a, b] = [path[Math.min(i, joints)], path[Math.min(i + 1, joints)]];
        const w = width * (1 - i / JOINTS * 0.6);
        for (const [[side, y], d] of [[a, -w], [a, w], [b, w], [a, -w], [b, w], [b, -w]]) {
          position.setXYZ(v++, x + across.x * (side + d), y, z + across.z * (side + d));
        }
      }
      return path;
    };
    const main = strip([0, SKY], JOINTS, (SKY - foot) / JOINTS, 0, 0.13);
    for (let k = 0; k < FORKS; k++) strip(main[3 + k * 3], 5, 1.7, k % 2 ? 1.1 : -1.1, 0.06);
    position.needsUpdate = true;
  }

  // Returns how brightly the sky is lit, from 0 to 1. strike is told how far off
  // each flash was, from 0 (overhead) to 1.
  function update(dt, stormy, { still, camera, middle, radius, strike }) {
    left = Math.max(0, left - dt);
    if ((stormy || aimed) && dt > 0) {
      next -= dt;
      if (next <= 0 || aimed) {
        next = 6 + Math.random() * 13;
        const distance = aimed ? 0 : Math.random();
        strike(distance);
        if (!still) {
          left = SECONDS;
          // Far strikes light up the clouds without a bolt in view.
          mesh.visible = distance < 0.65;
          if (mesh.visible) shape(camera, middle, radius);
        }
        aimed = null;
      }
    }
    if (!left) { mesh.visible = false; return 0; }
    // A flash, a flicker, and a weaker second flash.
    const t = 1 - left / SECONDS;
    const glow = Math.max((1 - t / 0.3) ** 2 * (t < 0.3 ? 1 : 0), t > 0.38 ? (1 - (t - 0.38) / 0.62) ** 2 * 0.65 : 0);
    material.opacity = Math.min(1, glow * 1.5);
    return glow;
  }

  return { mesh, update, hit: (place) => { aimed = place; } };
}
