import * as THREE from 'three';
import { inWeather } from './wet.js';

// What makes simple bodies look real from close by: they are rounded off, and get fur,
// feathers and bright eyes. Used for portraits, and for whoever stands near someone on foot.
// One number for a place, exact to a fifth of a millimetre, within 13 units of the middle.
const key = (x, y, z) => ((Math.round(x * 5000) + 65536) * 131072 + Math.round(y * 5000) + 65536) * 131072 + Math.round(z * 5000) + 65536;
// Which corners are at the same place: a number for each corner, and how many places there are.
function placesOf(at) {
  const known = new Map(), ids = new Int32Array(at.length / 3);
  for (let i = 0; i < ids.length; i++) {
    const place = key(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
    let id = known.get(place);
    if (id === undefined) known.set(place, (id = known.size));
    ids[i] = id;
  }
  return { ids, count: known.size };
}
export const SOFT_NOISE = `
        float grain(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float soft(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`;

// Splits the faces of a body and bends them outwards, so that it looks round. Sharp edges
// stay sharp, and small dark pieces become shining eyes and noses.
// rounds: how often each face is split in four.
export function refine(source, rounds = 2) {
  let at = Float64Array.from(source.getAttribute('position').array);
  let paint = Float64Array.from(source.getAttribute('color').array);
  let shine = shiny(at, paint);
  const { paints = [] } = source.userData;
  for (let round = 0; round < rounds; round++) {
    const normals = bentNormals(at, 0.35), corners = at.length / 3;
    // The point halfway along each edge, raised onto the curve that the normals suggest. Both
    // faces beside an edge must agree on its middle, or the skin would tear.
    const flat = new Float64Array(at.length), raised = new Float64Array(at.length);
    const after = (i) => (i % 3 === 2 ? i - 2 : i + 1);
    for (let i = 0; i < corners; i++) {
      const a = i * 3, b = after(i) * 3;
      let up = 0, down = 0;
      for (let k = 0; k < 3; k++) {
        const middle = (at[a + k] + at[b + k]) / 2;
        flat[a + k] = middle;
        up += (at[a + k] - middle) * normals[a + k];
        down += (at[b + k] - middle) * normals[b + k];
      }
      for (let k = 0; k < 3; k++) raised[a + k] = flat[a + k] + 0.5 * (up * normals[a + k] + down * normals[b + k]) * 0.75;
    }
    const { ids, count } = placesOf(flat), sums = new Float64Array(count * 3), shares = new Uint16Array(count);
    for (let i = 0; i < corners; i++) {
      shares[ids[i]] += 1;
      for (let k = 0; k < 3; k++) sums[ids[i] * 3 + k] += raised[i * 3 + k];
    }
    const next = new Float64Array(at.length * 4), colours = new Float64Array(at.length * 4), shines = new Uint8Array(corners * 4);
    let to = 0;
    const put = (i, half) => {
      const j = after(i);
      for (let k = 0; k < 3; k++) {
        next[to + k] = half ? sums[ids[i] * 3 + k] / shares[ids[i]] : at[i * 3 + k];
        colours[to + k] = half ? (paint[i * 3 + k] + paint[j * 3 + k]) / 2 : paint[i * 3 + k];
      }
      to += 3;
    };
    for (let f = 0; f < corners; f += 3) {
      shines.fill(shine[f], f * 4, f * 4 + 12);
      put(f, false); put(f, true); put(f + 2, true);
      put(f + 1, false); put(f + 1, true); put(f, true);
      put(f + 2, false); put(f + 2, true); put(f + 1, true);
      put(f, true); put(f + 1, true); put(f + 2, true);
    }
    at = next; paint = colours; shine = shines;
  }
  const normals = bentNormals(at, 0.35);
  // Painted again, now that there are more corners to hold the markings.
  const colour = new THREE.Color(), spot = new THREE.Vector3(), facing = new THREE.Vector3();
  for (let i = 0; i < at.length; i += 3) {
    const brush = paints[Math.floor(i / 9 / 4 ** rounds)];
    if (brush) colour.set(brush(spot.fromArray(at, i), facing.fromArray(normals, i))).toArray(paint, i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  geometry.setAttribute('shine', new THREE.Float32BufferAttribute(shine, 1));
  return geometry;
}

// Normals shared between the faces that meet at a point, unless they turn a sharp corner.
function bentNormals(at, sharp) {
  const corners = at.length / 3, faces = new Float64Array(at.length / 3), sizes = new Float64Array(corners / 3), out = new Float64Array(at.length);
  for (let f = 0; f < corners / 3; f++) {
    const i = f * 9, ux = at[i + 3] - at[i], uy = at[i + 4] - at[i + 1], uz = at[i + 5] - at[i + 2], vx = at[i + 6] - at[i], vy = at[i + 7] - at[i + 1], vz = at[i + 8] - at[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    // Larger faces count for more.
    faces[f * 3] = nx / size; faces[f * 3 + 1] = ny / size; faces[f * 3 + 2] = nz / size;
    sizes[f] = size;
  }
  // For each place, the corners there, as a chain.
  const { ids, count } = placesOf(at), first = new Int32Array(count).fill(-1), next = new Int32Array(corners);
  for (let i = corners - 1; i >= 0; i--) { next[i] = first[ids[i]]; first[ids[i]] = i; }
  for (let i = 0; i < corners; i++) {
    const own = Math.floor(i / 3) * 3, ox = faces[own], oy = faces[own + 1], oz = faces[own + 2];
    let x = 0, y = 0, z = 0;
    for (let j = first[ids[i]]; j >= 0; j = next[j]) {
      const f = Math.floor(j / 3), nx = faces[f * 3], ny = faces[f * 3 + 1], nz = faces[f * 3 + 2];
      if (nx * ox + ny * oy + nz * oz < sharp) continue;
      x += nx * sizes[f]; y += ny * sizes[f]; z += nz * sizes[f];
    }
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    out[i * 3] = x / length; out[i * 3 + 1] = y / length; out[i * 3 + 2] = z / length;
  }
  return out;
}

// 1 for each corner of a small dark piece, such as an eye.
function shiny(at, paint) {
  const parent = new Map();
  const root = (id) => { let up = id; while (parent.get(up) !== up) up = parent.get(up); return up; };
  const ids = [];
  for (let i = 0; i < at.length; i += 3) { const id = key(at[i], at[i + 1], at[i + 2]); ids.push(id); if (!parent.has(id)) parent.set(id, id); }
  for (let i = 0; i < ids.length; i += 3) for (const other of [ids[i + 1], ids[i + 2]]) parent.set(root(other), root(ids[i]));
  const pieces = new Map();
  ids.forEach((id, i) => {
    const r = root(id), piece = pieces.get(r) ?? { low: [9, 9, 9], high: [-9, -9, -9], light: 0, count: 0 };
    for (let k = 0; k < 3; k++) { piece.low[k] = Math.min(piece.low[k], at[i * 3 + k]); piece.high[k] = Math.max(piece.high[k], at[i * 3 + k]); }
    piece.light += paint[i * 3] + paint[i * 3 + 1] + paint[i * 3 + 2];
    piece.count += 1;
    pieces.set(r, piece);
  });
  return ids.map((id) => {
    const { low, high, light, count } = pieces.get(root(id));
    return Math.max(...high.map((value, k) => value - low[k])) < 0.075 && light / count < 0.25 ? 1 : 0;
  });
}

// Hair: fine streaks that lie along the body, and a soft bright edge against the light.
// weather: whether it stands in the living world, with its clouds and fog.
export function coat(feathered, weather = false) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  if (weather) inWeather(material);
  const air = weather ? material.onBeforeCompile : null;
  material.onBeforeCompile = (shader) => {
    air?.(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;\nvSpot = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vShine;
        varying vec3 vSpot;
        ${SOFT_NOISE}
        float hair(vec3 p) { return ${feathered
    ? 'soft(p * vec3(60.0, 60.0, 26.0)) * 0.5 + soft(p * vec3(150.0, 150.0, 60.0)) * 0.5'
    : 'soft(p * vec3(130.0, 90.0, 24.0)) * 0.55 + soft(p * vec3(260.0, 180.0, 46.0)) * 0.45'}; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Single hairs only show from close by. Further off they would flicker.
        float fineness = 1.0 - smoothstep(0.004, 0.016, fwidth(vSpot.x) + fwidth(vSpot.y) + fwidth(vSpot.z));
        float strand = mix(0.5, hair(vSpot), fineness);
        float patchy = soft(vSpot * 9.0);
        diffuseColor.rgb *= mix(mix(0.72, 1.24, strand) * mix(0.9, 1.08, patchy), 1.0, vShine);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, vShine);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 slope = vec3(dFdx(strand), dFdy(strand), 0.0);
        normal = normalize(normal - slope * 0.55 * (1.0 - vShine));`)
      .replace('#include <opaque_fragment>', `float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * edge * 0.45 * (1.0 - vShine);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `portrait-${feathered}-${weather}`;
  return material;
}
