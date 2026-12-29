import * as THREE from 'three';

// Twigs with leaves, drawn once onto one picture and cut out along their edges. Trees, ferns
// and bushes near someone on foot are made of these. All are in shades of grey-green, so that
// every plant can bring its own colour.
const CELL = 512, ACROSS = 3, DOWN = 2;
const NAMES = ['needles', 'broad', 'fine', 'fern', 'grass', 'herb'];
// The corner of a drawing in the picture, a little inside its frame.
export function cellOf(name) {
  const i = NAMES.indexOf(name), inset = 0.006;
  return { u: (i % ACROSS) / ACROSS + inset / ACROSS, v: Math.floor(i / ACROSS) / DOWN + inset / DOWN, wide: (1 - inset * 2) / ACROSS, high: (1 - inset * 2) / DOWN };
}

function random(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const tone = (light, warm = 0) => `rgb(${Math.round(light * (232 + warm * 30))} ${Math.round(light * 244)} ${Math.round(light * (212 - warm * 50))})`;

function leaf(pen, x, y, angle, long, wide, light, warm = 0) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.bezierCurveTo(long * 0.25, side * wide * 0.72, long * 0.7, side * wide * 0.55, long, 0);
    pen.closePath();
    pen.fillStyle = tone(light * (side > 0 ? 1 : 0.84), warm);
    pen.fill();
  }
  pen.strokeStyle = tone(Math.min(1, light * 1.16), warm);
  pen.lineWidth = Math.max(1, long * 0.022);
  pen.beginPath(); pen.moveTo(-long * 0.12, 0); pen.lineTo(long * 0.94, 0); pen.stroke();
  pen.restore();
}
const stem = (pen, points, wide, colour) => {
  pen.strokeStyle = colour;
  pen.lineCap = 'round';
  pen.lineWidth = wide;
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.stroke();
};
const TWIG = 'rgb(122 100 78)';

const DRAWINGS = {
  // A spruce bough: it grows to the right, with side twigs that hold the needles.
  needles(pen, roll) {
    const twig = (x, y, angle, long, thick) => {
      const steps = Math.floor(long / 4.2);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, px = x + Math.cos(angle) * long * t, py = y + Math.sin(angle) * long * t;
        for (const side of [-1, 1]) {
          const a = angle + side * (0.62 + roll() * 0.4), far = (21 + roll() * 9) * (1 - t * 0.35);
          stem(pen, [[px, py], [px + Math.cos(a) * far, py + Math.sin(a) * far]], 2.7, tone(0.5 + roll() * 0.42 + t * 0.08, 0.15 * t));
        }
      }
      stem(pen, [[x, y], [x + Math.cos(angle) * long * 0.8, y + Math.sin(angle) * long * 0.8]], thick, TWIG);
    };
    for (let i = 0; i < 15; i++) {
      const t = i / 15, x = 16 + t * 400, reach = 205 * (0.5 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.62))) * (1 - t * 0.35);
      for (const side of [-1, 1]) twig(x + side * 7, 256, side * (0.98 - t * 0.35 + (roll() - 0.5) * 0.22), reach * (0.82 + roll() * 0.3), 3);
    }
    twig(6, 256, 0, 480, 6);
  },
  broad(pen, roll) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + roll() * 0.6, far = 120 + roll() * 60, x = 256 + Math.cos(a) * far, y = 256 + Math.sin(a) * far;
      stem(pen, [[256, 256], [256 + Math.cos(a + 0.2) * far * 0.5, 256 + Math.sin(a + 0.2) * far * 0.5], [x, y]], 4, TWIG);
    }
    for (let k = 0; k < 34; k++) {
      const a = k * 2.4 + roll() * 0.5, far = 34 + 160 * Math.sqrt(k / 34) * (0.85 + roll() * 0.25);
      leaf(pen, 256 + Math.cos(a) * far, 256 + Math.sin(a) * far, a + (roll() - 0.5) * 1.5, 78 + roll() * 34, 40 + roll() * 12, 0.52 + roll() * 0.46, roll() * 0.4);
    }
  },
  fine(pen, roll) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + roll() * 0.5, long = 185 + roll() * 48;
      stem(pen, [[256, 256], [256 + Math.cos(a) * long, 256 + Math.sin(a) * long]], 3, TWIG);
      for (let i = 1; i < 14; i++) for (const side of [-1, 1]) {
        const far = (i / 14) * long;
        leaf(pen, 256 + Math.cos(a) * far, 256 + Math.sin(a) * far, a + side * (0.75 + roll() * 0.5), 36 + roll() * 17, 21 + roll() * 7, 0.55 + roll() * 0.43, roll() * 0.4);
      }
    }
  },
  // A fern leaf, or half of a palm's: leaflets on both sides of the stem, each notched.
  fern(pen, roll) {
    for (let i = 0; i < 25; i++) {
      const t = i / 25, x = 16 + t * 470, long = 232 * Math.sin(Math.PI * Math.min(1, 0.24 + t * 0.78)) ** 0.85 + 9;
      for (const side of [-1, 1]) {
        const a = side * (1.22 - t * 0.42), light = 0.6 + roll() * 0.3, parts = Math.max(3, Math.round(long / 15));
        for (let k = 0; k < parts; k++) {
          const far = (k / parts) * long, px = x + Math.cos(a) * far, py = 256 + Math.sin(a) * far, size = 24 * (1 - (k / parts) * 0.72) * Math.min(1, long / 90 + 0.35);
          for (const s of [-1, 1]) leaf(pen, px, py, a + s * 0.95, size, size * 0.72, light * (s === side ? 1 : 0.86));
        }
        stem(pen, [[x, 256], [x + Math.cos(a) * long, 256 + Math.sin(a) * long]], 2.2, tone(0.72, 0.4));
      }
    }
    stem(pen, [[0, 256], [500, 256]], 6, 'rgb(150 128 86)');
  },
  // Blades that come out of the ground one by one, each thin at its foot, so that a tuft has no
  // straight lower edge.
  grass(pen, roll) {
    for (let k = 0; k < 46; k++) {
      const x = 90 + roll() * 332, high = 210 + roll() * 285, bend = (roll() - 0.5) * 230 + (x - 256) * 0.5, wide = 7 + roll() * 6, light = 0.5 + roll() * 0.45;
      const foot = 512 - 78 * roll() * (0.35 + 0.65 * Math.abs(x - 256) / 166), full = foot - high * 0.22;
      const shade = pen.createLinearGradient(0, 512, 0, 512 - high);
      shade.addColorStop(0, tone(light * 0.68, 0.2)); shade.addColorStop(0.5, tone(light)); shade.addColorStop(1, tone(Math.min(1, light * 1.15), 0.5));
      pen.fillStyle = shade;
      pen.beginPath();
      pen.moveTo(x, foot);
      pen.quadraticCurveTo(x - wide, foot - 14, x - wide * 0.9, full);
      pen.quadraticCurveTo(x - wide * 0.5 + bend * 0.15, 512 - high * 0.6, x + bend, 512 - high);
      pen.quadraticCurveTo(x + wide * 0.9 + bend * 0.15, 512 - high * 0.6, x + wide * 0.9, full);
      pen.quadraticCurveTo(x + wide, foot - 14, x, foot);
      pen.fill();
    }
  },
  // Low plants seen from above.
  herb(pen, roll) {
    for (let k = 0; k < 17; k++) {
      const a = k * 2.4, far = 190 * Math.sqrt(k / 17), x = 256 + Math.cos(a) * far, y = 256 + Math.sin(a) * far, light = 0.55 + roll() * 0.4, turn = roll() * 6;
      for (let i = 0; i < 3; i++) leaf(pen, x, y, turn + i * 2.09, 50 + roll() * 16, 44, light * (0.9 + roll() * 0.2), roll() * 0.3);
    }
  },
};

let made = null;
export function leafPicture() {
  if (made) return made;
  const canvas = Object.assign(document.createElement('canvas'), { width: CELL * ACROSS, height: CELL * DOWN });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  NAMES.forEach((name, i) => {
    pen.save();
    pen.beginPath();
    pen.rect((i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL, CELL, CELL);
    pen.clip();
    pen.translate((i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL);
    DRAWINGS[name](pen, random(77 + i * 31));
    pen.restore();
  });
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  // Empty places take the colour of leaves too, or every edge would get a dark line.
  for (let k = 0; k < data.length; k += 4) if (data[k + 3] < 200) { data[k] = 160; data[k + 1] = 170; data[k + 2] = 146; }
  made = new THREE.DataTexture(new Uint8Array(data.buffer), canvas.width, canvas.height);
  Object.assign(made, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return made;
}

// Keeps thin leaves from vanishing further away, lights both sides of a leaf as one round
// crown, and lets the sun shine through.
export const leafUniforms = { leafSun: { value: new THREE.Vector3(0, 1, 0) }, leafGlow: { value: new THREE.Color(0, 0, 0) } };
export function cutLeaves(shader) {
  Object.assign(shader.uniforms, leafUniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 leafSun;\nuniform vec3 leafGlow;')
    .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 dots = vMapUv * vec2(textureSize(map, 0));
        vec2 dx = dFdx(dots), dy = dFdy(dots);
        // Living leaves are full of colour.
        diffuseColor.rgb = max(vec3(0.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, 1.35)) * vec3(1.1, 1.06, 0.9);
        diffuseColor.a *= 1.0 + 0.28 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
      }`)
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 1.0, 0.45) * leafGlow * pow(max(dot(normalize(vViewPosition), -normalize((viewMatrix * vec4(leafSun, 0.0)).xyz)), 0.0), 3.0);`);
}
export const leafMaterial = (more) => new THREE.MeshStandardMaterial({ map: leafPicture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, ...more });
export const leafShadow = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafPicture(), alphaTest: 0.42, side: THREE.DoubleSide });
