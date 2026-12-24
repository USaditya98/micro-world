import * as THREE from 'three';
import { BOARD, PIECE } from '../data/levels.js';
import { BASE } from './terrain.js';

const GLOW = '#ffd05c';
const STRIP = 1.2;
const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

// Glowing outlines where the next piece of land can go.
export function createEdges() {
  const group = new THREE.Group();
  let spots = [];
  let hovered = null;

  const glow = () => new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, depthWrite: false, side: THREE.DoubleSide });

  function show(world, pieces) {
    for (const { plate, frame } of spots) {
      for (const mesh of [plate, ...frame.children]) mesh.geometry.dispose();
      plate.material.dispose();
      frame.children[0].material.dispose();
    }
    group.clear();
    hovered = null;
    spots = pieces.map((piece) => {
      const x = ((piece % BOARD) + 0.5) * PIECE - world.size / 2;
      const z = (Math.floor(piece / BOARD) + 0.5) * PIECE - world.size / 2;
      const plate = new THREE.Mesh(flat(PIECE - 0.6, PIECE - 0.6), glow());
      plate.userData.piece = piece;
      const frame = new THREE.Group();
      const material = glow();
      const side = PIECE / 2 - STRIP / 2 - 0.3;
      const bar = (w, d, dx, dz) => {
        const mesh = new THREE.Mesh(flat(w, d), material);
        mesh.position.set(dx, 0.03, dz);
        frame.add(mesh);
      };
      for (const s of [-1, 1]) {
        bar(PIECE - 0.6, STRIP, 0, s * side);
        bar(STRIP, PIECE - 0.6 - STRIP * 2, s * side, 0);
      }
      // A plus sign in the middle.
      bar(5, STRIP, 0, 0);
      for (const s of [-1, 1]) bar(STRIP, (5 - STRIP) / 2, 0, s * (5 + STRIP) / 4);
      const spot = new THREE.Group();
      spot.add(plate, frame);
      spot.position.set(x, BASE, z);
      group.add(spot);
      return { piece, plate, frame };
    });
  }

  function update(seconds, still) {
    const pulse = still ? 0.5 : 0.5 + Math.sin(seconds * 3) * 0.5;
    for (const { piece, plate, frame } of spots) {
      const near = piece === hovered;
      plate.material.opacity = near ? 0.45 : 0.12 + pulse * 0.08;
      frame.children[0].material.opacity = near ? 1 : 0.45 + pulse * 0.35;
    }
  }

  return {
    group,
    show,
    update,
    hover: (piece) => { hovered = piece; },
    get plates() { return spots.map((spot) => spot.plate); },
  };
}
