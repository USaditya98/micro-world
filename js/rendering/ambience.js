import * as THREE from 'three';

const MOTES = 90;
const SPAN = 90;
const HILLS = 26;

// Scenery that only the start screen has: far hills, and pollen floating
// in the light.
export function createAmbience() {
  const group = new THREE.Group();
  group.visible = false;
  const dummy = new THREE.Object3D();
  const flat = (color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 });

  const hills = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), flat('#5f8f76'), HILLS);
  for (let i = 0; i < HILLS; i++) {
    const angle = Math.PI * (1.02 + (i / HILLS) * 0.96) + Math.random() * 0.06;
    const away = 52 + (i % 3) * 11;
    dummy.position.set(Math.cos(angle) * away, 0, Math.sin(angle) * away);
    dummy.rotation.set(0, Math.random() * 6, 0);
    dummy.scale.set(13 + Math.random() * 9, 5 + (i % 3) * 2.5 + Math.random() * 4, 11 + Math.random() * 6);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
  }
  // A meadow beyond the edge of the land, so the forest seems to go on.
  const meadow = new THREE.Mesh(new THREE.CircleGeometry(110, 40).rotateX(-Math.PI / 2).translate(0, -1.7, 0), flat('#86ac68'));

  const spots = new Float32Array(MOTES * 3);
  const motes = Array.from({ length: MOTES }, () => ({ x: Math.random() * 30 - 15, y: Math.random() * 6 + 1, z: Math.random() * 26 - 10, phase: Math.random() * 6.28 }));
  const pollen = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)),
    new THREE.PointsMaterial({ color: '#fff3c4', size: 0.07, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  pollen.frustumCulled = false;
  group.add(hills, meadow, pollen);

  function update(time) {
    motes.forEach(({ x, y, z, phase }, i) => {
      spots[i * 3] = x + Math.sin(time * 0.22 + phase) * 1.4;
      spots[i * 3 + 1] = y + Math.sin(time * 0.35 + phase * 2) * 0.5;
      spots[i * 3 + 2] = z + Math.cos(time * 0.18 + phase) * 1.2;
    });
    pollen.geometry.attributes.position.needsUpdate = true;
  }
  update(0);
  return { group, update };
}
