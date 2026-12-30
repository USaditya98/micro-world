import * as THREE from 'three';
import { joinUp, MILL, MODELS, sails, stalks, STUFF, wheel } from './houses.js';

// Small pictures of the buildings for the Village Builder, from their own models. They are drawn once,
// one after another, and kept for as long as the page is open.
const WIDE = 150, HIGH = 112;
const kept = new Map();
let work = null;

const moved = (pieces, [x, y, z]) => { for (const { shape } of pieces) shape.translate(x, y, z); return pieces; };
function piecesOf(kind) {
  const pieces = MODELS[kind]();
  if (kind === 'windmill') pieces.push(...moved(sails(), MILL.hub));
  if (kind === 'watermill') pieces.push(...moved(wheel(), MILL.wheel));
  return pieces.map((piece) => (piece.stuff === STUFF.dyed ? { ...piece, colour: '#b4281d' } : piece));
}
async function drawAll(kinds) {
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(WIDE, HIGH, false);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, WIDE / HIGH, 0.1, 80), sun = new THREE.DirectionalLight('#fff0d4', 3.1);
    sun.position.set(-3, 5, 5);
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a60', 1.7), sun);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), gold = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#d8a23a', side: THREE.DoubleSide });
    for (const kind of kinds) {
      await new Promise((resolve) => { setTimeout(resolve, 10); });
      const group = new THREE.Group();
      if (kind === 'bridge') { const { bridge } = await import('./houses.js'); group.add(new THREE.Mesh(joinUp(bridge(4)), paint)); group.rotation.y = 1.15; } else group.add(new THREE.Mesh(joinUp(piecesOf(kind)), paint));
      if (kind === 'wheat') group.add(new THREE.Mesh(stalks(), gold));
      scene.add(group);
      const ball = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere()), far = ball.radius / Math.sin((24 * Math.PI) / 360) * 0.86;
      camera.position.set(ball.center.x + far * 0.5, ball.center.y + far * 0.42, ball.center.z + far * 0.76);
      camera.lookAt(ball.center);
      renderer.render(scene, camera);
      const picture = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH });
      picture.getContext('2d').drawImage(renderer.domElement, 0, 0);
      kept.set(kind, picture);
      scene.remove(group);
      group.traverse((thing) => thing.geometry?.dispose());
    }
  } catch (error) {
    console.error('The pictures of the buildings could not be drawn', error);
  } finally {
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}

// frames: which picture goes where, as [kind, element] pairs.
export async function fillBuildings(frames, all) {
  work ??= drawAll(all);
  const show = () => { for (const [kind, node] of frames) if (kept.has(kind) && !node.firstChild) { const copy = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }); copy.getContext('2d').drawImage(kept.get(kind), 0, 0); node.append(copy); } };
  show();
  if (frames.every(([, node]) => node.firstChild)) return;
  const timer = setInterval(show, 60);
  await work;
  clearInterval(timer);
  show();
}
