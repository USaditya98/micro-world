import * as THREE from 'three';
import { createOne, roomOf } from './bodies.js';
import { fishShape } from './fish.js';
import { sampleTree } from './trees.js';

// Small pictures of the animals for the list, drawn from their own models.
export function createAnimalPictures(size) {
  const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  const sun = new THREE.DirectionalLight('#fff0d4', 2.9);
  sun.position.set(2.5, 4, 3);
  scene.add(sun, new THREE.HemisphereLight('#eaf4f6', '#8a7a5c', 1.7));
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  // One of each kind of coat is kept, so that its shader is made only once.
  const coats = new Map();
  const box = new THREE.Box3(), side = new THREE.Vector3(), centre = new THREE.Vector3();
  // From a little above, with the whole of it in view.
  function picture(root, close, room = null) {
    scene.add(root);
    root.updateMatrixWorld(true);
    (room ? box.copy(room).applyMatrix4(root.matrixWorld) : box.setFromObject(root)).getSize(side);
    box.getCenter(centre);
    const far = Math.max(side.y, Math.hypot(side.x, side.z) * 0.86) * close;
    camera.position.set(centre.x, centre.y + far * 0.16, centre.z + far);
    camera.lookAt(centre);
    renderer.render(scene, camera);
    scene.remove(root);
    const copy = Object.assign(document.createElement('canvas'), { width: size, height: size });
    copy.getContext('2d').drawImage(renderer.domElement, 0, 0);
    return copy;
  }
  return {
    takeFish(id) {
      const mesh = new THREE.Mesh(fishShape(id), coat);
      mesh.rotation.y = 1.25;
      const taken = picture(mesh, 2.75);
      mesh.geometry.dispose();
      return taken;
    },
    takeTree(id) {
      const { wood, leaves, bark, leaf } = sampleTree(id, 0), root = new THREE.Group();
      const looks = [bark, leaf(0.35)].map((color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, side: THREE.DoubleSide, vertexColors: false }));
      root.add(new THREE.Mesh(wood, looks[0]), new THREE.Mesh(leaves, looks[1]));
      const taken = picture(root, 3.1);
      for (const look of looks) look.dispose();
      return taken;
    },
    take(id) {
      const one = createOne(id, { detail: 1 }), room = roomOf(one.body);
      one.group.rotation.y = 0.72;
      const taken = picture(one.group, 2.6, room);
      if (coats.has(one.body.coat)) one.dispose(); else coats.set(one.body.coat, one);
      return taken;
    },
    dispose() {
      coat.dispose();
      for (const one of coats.values()) one.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
