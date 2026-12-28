import * as THREE from 'three';
import { BASE } from './terrain.js';

const GLOW = '#ffd05c';
const STRIP = 0.9;

// The same outline, moved inwards by so much. Only for outlines with square corners.
function inset(points, by) {
  const area = points.reduce((sum, [x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]; return sum + x * ny - nx * y; }, 0);
  const turn = Math.sign(area) * by;
  const inwards = ([ax, ay], [bx, by_]) => { const long = Math.hypot(bx - ax, by_ - ay); return [(-(by_ - ay) / long) * turn, ((bx - ax) / long) * turn]; };
  return points.map((p, i) => {
    const before = inwards(points.at(i - 1), p), after = inwards(p, points[(i + 1) % points.length]);
    return [p[0] + before[0] + after[0], p[1] + before[1] + after[1]];
  });
}

const path = (Kind, points) => new Kind(points.map(([x, y]) => new THREE.Vector2(x, -y)));
function flat(points, hole = null) {
  const shape = path(THREE.Shape, points);
  if (hole) shape.holes.push(path(THREE.Path, hole));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}
const box = ([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// Glowing areas beside the land, where it can grow.
export function createEdges() {
  const group = new THREE.Group();
  let spots = [];
  let hovered = null;

  const glow = () => new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, depthWrite: false, side: THREE.DoubleSide });

  // places: from availableSpots.
  function show(world, places) {
    for (const spot of spots) for (const mesh of [spot.plate, spot.frame, ...spot.whole.children]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    group.clear();
    hovered = null;
    const half = world.size / 2;
    spots = places.map(({ id, outline, rects }) => {
      const plate = new THREE.Mesh(flat(inset(outline, 0.25)), glow());
      plate.userData.piece = id;
      const frame = new THREE.Mesh(flat(inset(outline, 0.25), inset(outline, 0.25 + STRIP)), glow());
      frame.position.y = 0.03;
      // Everything that would be added, shown while pointing at it.
      const whole = new THREE.Group();
      for (const rect of rects) whole.add(new THREE.Mesh(flat(box(rect)), glow()));
      whole.position.y = -0.05;
      const spot = new THREE.Group();
      spot.add(plate, frame, whole);
      spot.position.set(-half, BASE, -half);
      group.add(spot);
      return { id, plate, frame, whole };
    });
  }

  function update(seconds, still) {
    const pulse = still ? 0.5 : 0.5 + Math.sin(seconds * 3) * 0.5;
    for (const { id, plate, frame, whole } of spots) {
      const near = id === hovered;
      plate.material.opacity = near ? 0.3 : 0.12 + pulse * 0.08;
      frame.material.opacity = near ? 1 : 0.45 + pulse * 0.35;
      whole.visible = near;
      for (const mesh of whole.children) mesh.material.opacity = 0.3;
    }
  }

  return {
    group,
    show,
    update,
    hover: (id) => { hovered = id; },
    get plates() { return spots.map((spot) => spot.plate); },
  };
}
