import * as THREE from 'three';

// Many of one thing, drawn simply. Those around someone on foot are drawn finely instead, and
// only those: nobody can tell the rest apart.
export function nearAndFar(mesh, most = 90) {
  let all = null, count = 0, fine = null, at = null;

  function split() {
    const { array } = mesh.instanceMatrix, near = fine.instanceMatrix.array;
    let far = 0, close = 0;
    for (let i = 0; i < count; i++) {
      const o = i * 16, dx = all[o + 12] - at.x, dz = all[o + 14] - at.z;
      if (close < most && dx * dx + dz * dz < at.reach * at.reach) near.set(all.subarray(o, o + 16), 16 * close++);
      else array.set(all.subarray(o, o + 16), 16 * far++);
    }
    mesh.count = far;
    fine.count = close;
    fine.visible = close > 0;
    mesh.instanceMatrix.needsUpdate = fine.instanceMatrix.needsUpdate = true;
  }

  return {
    // To be called once every thing is in its place, and after each change.
    placed() {
      count = mesh.count;
      all = mesh.instanceMatrix.array.slice(0, count * 16);
      if (at) split();
    },
    // Around x, z on the ground, or nowhere. closeUp: the fine shape and what it is made of.
    around(x, z, reach, closeUp) {
      if (at && Math.hypot(at.x - x, at.z - z) < reach * 0.2) return;
      if (!fine) {
        fine = new THREE.InstancedMesh(closeUp.geometry, closeUp.material, most);
        fine.frustumCulled = false;
        fine.castShadow = mesh.castShadow;
        fine.receiveShadow = mesh.receiveShadow;
        // Goes up and down with the others.
        mesh.add(fine);
      }
      at = { x, z, reach };
      split();
    },
    nowhere() {
      if (!at) return;
      at = null;
      mesh.instanceMatrix.array.set(all);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = count;
      fine.visible = false;
    },
    dispose() { fine?.dispose(); },
  };
}
