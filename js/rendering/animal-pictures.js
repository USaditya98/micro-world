import * as THREE from 'three';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';

const still = { walk: 0, run: 0, fly: 0, rest: 0, down: 0, eat: 0, stalk: 0 };

// Small pictures of the animals for the list, drawn from their own models.
export function createAnimalPictures(size) {
  const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  const sun = new THREE.DirectionalLight('#fff0d4', 2.9);
  sun.position.set(2.5, 4, 3);
  scene.add(sun, new THREE.HemisphereLight('#eaf4f6', '#8a7a5c', 1.7));
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  const box = new THREE.Box3(), side = new THREE.Vector3(), centre = new THREE.Vector3();
  return {
    take(id) {
      const model = (MODELS[id] ?? NATIVE_MODELS[id])(), nodes = [];
      model.root.traverse((node) => { if (node.userData.geometry) nodes.push(node); });
      for (const node of nodes) node.add(new THREE.Mesh(node.userData.geometry, coat));
      model.pose({ ...still, gait: 0, antlered: 1, time: 0 });
      model.root.rotation.y = 0.72;
      scene.add(model.root);
      model.root.updateMatrixWorld(true);
      box.setFromObject(model.root).getSize(side);
      box.getCenter(centre);
      const far = Math.max(side.y, Math.hypot(side.x, side.z) * 0.86) * 2.75;
      camera.position.set(centre.x, centre.y + far * 0.16, centre.z + far);
      camera.lookAt(centre);
      renderer.render(scene, camera);
      scene.remove(model.root);
      const picture = Object.assign(document.createElement('canvas'), { width: size, height: size });
      picture.getContext('2d').drawImage(renderer.domElement, 0, 0);
      return picture;
    },
    dispose() {
      coat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
