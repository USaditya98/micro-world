import * as THREE from 'three';

// All the parts of a model as one shape, standing still.
export function inOnePiece(parts) {
  const corners = [], colours = [], normals = [], v = new THREE.Vector3();
  for (const { geometry, matrix } of parts) {
    const { position, color, normal } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      corners.push(...v.fromBufferAttribute(position, i).applyMatrix4(matrix));
      normals.push(...v.fromBufferAttribute(normal, i).transformDirection(matrix));
      colours.push(color.getX(i), color.getY(i), color.getZ(i));
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  whole.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  whole.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return whole;
}

// A rougher copy of a shape, for when it is only a few dots tall. Corners that are close
// together become one, and the faces between them go.
export function lighter(geometry, across = 4) {
  const { position, color } = geometry.attributes, { index } = geometry;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const at = (axis, i) => position.array[i * position.itemSize + axis];
  const low = min.toArray(), step = max.toArray().map((v, axis) => Math.max(1e-6, (v - low[axis]) / across));
  const spots = new Map(), spotOf = [];
  for (let i = 0; i < position.count; i++) {
    const key = [0, 1, 2].reduce((sum, axis) => sum * (across + 1) + Math.round((at(axis, i) - low[axis]) / step[axis]), 0);
    if (!spots.has(key)) spots.set(key, { x: 0, y: 0, z: 0, n: 0 });
    const spot = spots.get(key);
    spot.x += at(0, i); spot.y += at(1, i); spot.z += at(2, i); spot.n += 1;
    spotOf.push(spot);
  }
  const corners = [], colours = [], known = new Set(), names = new Map([...spots.values()].map((spot, i) => [spot, i]));
  const count = index?.count ?? position.count;
  for (let i = 0; i < count; i += 3) {
    const face = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k)), [a, b, c] = face.map((v) => spotOf[v]);
    if (a === b || b === c || a === c) continue;
    const name = [a, b, c].map((spot) => names.get(spot)).sort((p, q) => p - q).join();
    if (known.has(name)) continue;
    known.add(name);
    for (const v of face) {
      const spot = spotOf[v];
      corners.push(spot.x / spot.n, spot.y / spot.n, spot.z / spot.n);
      if (color) for (let k = 0; k < 3; k++) colours.push(color.array[v * color.itemSize + k]);
    }
  }
  const light = new THREE.BufferGeometry();
  light.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  if (color) light.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  light.computeVertexNormals();
  return light;
}
