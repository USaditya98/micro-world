import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { cellAt, inside, isWet, streamNear } from '../world/grid.js';
import { drawnHeight, drawnLevel } from './bed.js';
import { waterUniforms } from './water-light.js';
import { AIR, wetUniforms } from './wet.js';
import { WIND_DIRECTION, windUniforms } from './wind.js';

// The surface sits a little above the level that decides which cells are wet,
// so that fords and beaches get a thin film of water.
const FILM = 0.035;
const RIPPLES = 12;
const RIPPLE_EVERY = 0.35;
// Each cell is split this many times each way, so waves have a shape.
const SPLIT = 2;

const VERTEX = `
  attribute float bed;
  attribute float part; // 0 surface, 1 top of a cut side, 2 bottom of a cut side
  attribute vec2 flow;
  uniform float waterTime;
  uniform float waterHeight;
  uniform float chop;
  uniform float ice;
  uniform vec2 windDirection;
  uniform float windPhase;
  uniform float windStrength;
  varying float vGust;
  uniform mat4 mirrorMatrix;
  varying vec3 vSpot;
  varying float vBed;
  varying float vSide;
  varying float vCrest;
  varying vec2 vFlow;
  varying vec4 vMirror;
  #include <fog_pars_vertex>
  void main() {
    vec2 p = position.xz;
    vec2 across = vec2(-windDirection.y, windDirection.x);
    float wave = sin(dot(p, windDirection) * 1.5 - waterTime * 1.5)
      + 0.55 * sin(dot(p, windDirection * 0.8 + across * 0.6) * 2.7 - waterTime * 2.1 + 1.3)
      + 0.4 * sin(p.x * 3.9 + waterTime * 1.3) * sin(p.y * 3.5 - waterTime * 1.1);
    // Streams carry their own small waves downhill.
    wave += length(flow) * 0.6 * sin(dot(p, flow) * 4.5 - waterTime * 4.0);
    float deep = clamp((waterHeight - bed) / 0.35, 0.0, 1.0);
    // Ice lies flat.
    wave *= 1.0 - ice * (1.0 - smoothstep(0.02, 0.2, length(flow)));
    // The same gusts that bend the trees ruffle the water.
    vGust = 0.5 + 0.5 * sin(windPhase - dot(p, windDirection) * 0.35);
    float top = waterHeight + wave * chop * (0.65 + 0.7 * vGust) * (0.2 + 0.8 * deep);
    vec3 at = position;
    at.y = part < 0.5 ? top : part < 1.5 ? max(bed, top) : bed;
    vSpot = (modelMatrix * vec4(at, 1.0)).xyz;
    vBed = bed;
    vSide = part;
    vCrest = wave;
    vFlow = flow;
    vMirror = mirrorMatrix * vec4(vSpot.x, waterHeight, vSpot.z, 1.0);
    vec4 mvPosition = viewMatrix * vec4(vSpot, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAGMENT = `
  ${AIR}
  uniform float waterTime;
  uniform float waterHeight;
  uniform float chop;
  uniform float ice;
  uniform float snowy;
  uniform float rain;
  uniform float murk;
  uniform float mud;
  uniform float reflecting;
  uniform float windStrength;
  varying float vGust;
  uniform vec3 daylight;
  uniform vec3 sky;
  uniform vec3 sunDirection;
  uniform vec3 sunColor;
  uniform sampler2D mirror;
  varying vec3 vSpot;
  varying float vBed;
  varying float vSide;
  varying float vCrest;
  varying vec2 vFlow;
  varying vec4 vMirror;
  #include <fog_pars_fragment>

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec2 p = vSpot.xz;
    vec3 shallowColor = mix(vec3(0.12, 0.55, 0.56), vec3(0.32, 0.36, 0.13), murk);
    vec3 deepColor = mix(vec3(0.02, 0.17, 0.26), vec3(0.09, 0.13, 0.05), murk);
    // Brown with soil that rain has washed in. Lakes are larger than rivers, so it shows less.
    float brown = smoothstep(0.0, 0.9, mud);
    shallowColor = mix(shallowColor, vec3(0.3, 0.155, 0.05), brown * 0.85);
    deepColor = mix(deepColor, vec3(0.15, 0.07, 0.022), brown * 0.85);
    vec3 color;
    float alpha;

    if (vSide > 0.001) {
      // The cut side of the land, like the glass of an aquarium.
      float down = waterHeight - vSpot.y;
      color = mix(shallowColor, deepColor, 1.0 - exp(-down * 1.5)) * daylight;
      color += daylight * 0.5 * smoothstep(0.045, 0.0, down);
      alpha = 0.42 + 0.3 * smoothstep(0.2, 2.0, down) + 0.35 * smoothstep(0.045, 0.0, down);
    } else {
      float depth = max(0.0, vSpot.y - vBed);
      vec3 normal = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
      if (normal.y < 0.0) normal = -normal;
      // Fine shimmer on top of the flat facets.
      float ruffled = windStrength * smoothstep(0.35, 0.95, vGust * 0.75 + noise(p * 0.55 - waterTime * 0.12) * 0.45);
      float busy = 0.018 + chop * 0.9 + 0.05 * ruffled;
      normal.xz += busy * vec2(sin(p.x * 8.0 + waterTime * 2.0 + 2.0 * sin(p.y * 5.0)), sin(p.y * 7.0 - waterTime * 1.7 + 2.0 * sin(p.x * 6.0)));

      float rings = 0.0;
      // Harder rain adds a second, finer layer of rings.
      for (int layer = 0; layer < 2; layer++) {
        if (rain < 0.01 + float(layer) * 0.5) break;
        float fine = 2.4 + float(layer) * 1.7;
        vec2 cell = floor(p * fine) + float(layer) * 31.0;
        float seed = hash(cell);
        float beat = waterTime * 1.5 + seed * 7.0;
        float age = fract(beat);
        vec2 middle = (cell + 0.3 + 0.4 * vec2(hash(cell + floor(beat)), hash(cell - floor(beat))) - float(layer) * 31.0) / fine;
        float from = distance(p, middle) - age * 0.17;
        rings += rain * step(seed, 0.25 + rain) * exp(-from * from * 5000.0) * (1.0 - age) * 1.3;
      }
      normal = normalize(normal);

      // The deeper it is, the less light comes back up: from clear, over green, to nearly black blue.
      float gone = 1.0 - exp(-depth * 1.7);
      color = mix(shallowColor, deepColor, gone) * daylight * (1.0 - 0.42 * smoothstep(0.7, 2.4, depth));
      alpha = min(0.97, mix(0.24, 1.0, 1.0 - exp(-depth * 1.9)) + max(murk, brown) * 0.15);

      color *= 1.0 - 0.2 * ruffled;
      // Facets turned towards the sun are lighter, which shows the waves.
      color *= 1.0 + clamp((dot(normal, sunDirection) - sunDirection.y) * 1.6, -0.35, 0.45);

      vec3 view = normalize(cameraPosition - vSpot);
      // Muddy water shows its own colour more than the sky.
      float glance = (0.1 + 0.72 * pow(1.0 - max(dot(normal, view), 0.0), 3.0)) * (1.0 - 0.5 * brown);
      vec2 at = vMirror.xy / vMirror.w + normal.xz * 0.07;
      vec3 seen = mix(sky, texture2D(mirror, clamp(at, 0.002, 0.998)).rgb, reflecting);
      color = mix(color, seen, glance);
      alpha = mix(alpha, 1.0, glance);

      float glint = pow(max(dot(normal, normalize(view + sunDirection)), 0.0), 220.0);
      color += sunColor * glint;
      alpha += glint;

      // Foam laps along the shore, and runs in lines down a stream.
      float patches = noise(p * 5.0 + waterTime * 0.15);
      float reach = 0.022 + 0.016 * sin(waterTime * 1.2 + patches * 5.0) + chop * 0.35;
      float foam = (1.0 - smoothstep(reach * 0.4, reach, depth)) * (0.45 + 0.55 * patches);
      float speed = length(vFlow);
      if (speed > 0.01) {
        vec2 along = vFlow / speed;
        float line = noise(vec2(dot(p, along) * 1.3 - waterTime * 1.9, dot(p, vec2(-along.y, along.x)) * 6.0));
        foam += speed * smoothstep(0.6, 0.85, line) * (0.3 + 0.6 * (1.0 - smoothstep(0.03, 0.2, depth)));
      }
      foam += smoothstep(0.045, 0.085, chop) * smoothstep(1.25, 1.75, vCrest) * patches * 0.8;
      foam += rings * 0.3;
      // Ice spreads from the shallows, and leaves running water open.
      float sheet = ice * (1.0 - smoothstep(0.02, 0.2, speed));
      float iced = sheet > 0.0 ? smoothstep(0.0, 0.12, sheet * 1.5 - min(depth, 0.2 + depth * 0.16) * 0.75 - noise(p * 1.7) * 0.25) : 0.0;
      foam *= 1.0 - iced;
      foam = clamp(foam, 0.0, 0.85);
      color = mix(color, vec3(0.93, 0.98, 0.96) * daylight, foam);
      alpha = max(alpha, foam);
      if (iced > 0.0) {
        // Cracks run between uneven plates.
        vec2 bent = p * 0.55 + 0.6 * vec2(noise(p * 0.8), noise(p * 0.8 + 9.0));
        float crack = 1.0 - smoothstep(0.0, 0.03, abs(noise(bent * 1.6) - 0.5)) + 0.6 * (1.0 - smoothstep(0.0, 0.02, abs(noise(bent * 3.1 + 5.0) - 0.5)));
        vec3 frozen = mix(vec3(0.42, 0.62, 0.72), vec3(0.68, 0.82, 0.88), noise(p * 0.9)) + 0.18 * min(crack, 1.0);
        float drift = smoothstep(0.75, 0.35, noise(p * 0.6 + 3.0) + (1.0 - snowy) * 0.8);
        frozen = mix(frozen, vec3(0.93, 0.96, 0.98), drift);
        frozen = mix(frozen * daylight, seen, glance * 0.45 * (1.0 - drift));
        color = mix(color, frozen, iced);
        alpha = mix(alpha, 0.8 + 0.2 * drift, iced);
      }
    }
    if (vSide < 0.001) {
      // The shade of clouds, and mist over the water.
      color *= mix(1.0, underCloud(vSpot.xz), 0.7);
      float hidden = veil(vSpot);
      color = mix(color, airColor, hidden);
      alpha = mix(alpha, 1.0, hidden);
    }
    gl_FragColor = vec4(color, min(alpha, 1.0));
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const MIRROR_SIZE = 512;
const RIPPLE_REACH = 1.7;
const RIPPLE_SECONDS = 3;

// Rings spreading over the water. Each is a small square of its own, so only the
// pixels beneath a ring cost anything.
function createRipples(daylight) {
  const starts = new THREE.InstancedBufferAttribute(new Float32Array(RIPPLES * 4).fill(-99), 4);
  const geometry = new THREE.InstancedBufferGeometry();
  const square = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  geometry.setIndex(square.index);
  geometry.setAttribute('position', square.getAttribute('position'));
  geometry.setAttribute('start', starts);
  geometry.instanceCount = RIPPLES;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...waterUniforms, daylight, lift: { value: 0 } },
    vertexShader: `
      attribute vec4 start; // x, z, time, strength
      uniform float waterTime;
      uniform float waterHeight;
      uniform float lift;
      varying vec2 vAway;
      varying float vAge;
      varying float vStrength;
      void main() {
        vAge = waterTime - start.z;
        vStrength = start.w;
        vAway = position.xz * ${RIPPLE_REACH.toFixed(1)};
        // Rings that are over shrink to nothing.
        float on = vAge >= 0.0 && vAge < ${RIPPLE_SECONDS.toFixed(1)} ? 1.0 : 0.0;
        vec3 at = vec3(start.x + vAway.x * on, waterHeight + lift, start.y + vAway.y * on);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 daylight;
      varying vec2 vAway;
      varying float vAge;
      varying float vStrength;
      void main() {
        float from = length(vAway) - vAge * 0.45;
        float ring = cos(from * 24.0) * exp(-from * from * 45.0) * (1.0 - vAge / ${RIPPLE_SECONDS.toFixed(1)}) * vStrength;
        // Light on the crests, dark in the troughs.
        vec3 color = ring > 0.0 ? vec3(0.95, 1.0, 1.0) * daylight : vec3(0.02, 0.12, 0.17) * daylight;
        gl_FragColor = vec4(color, abs(ring) * (ring > 0.0 ? 0.55 : 0.35));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  let next = 0;
  function add(x, z, strength) {
    starts.setXYZW(next, x, z, waterUniforms.waterTime.value, strength);
    starts.needsUpdate = true;
    next = (next + 1) % RIPPLES;
  }
  return { mesh, add, setLift: (value) => { material.uniforms.lift.value = value; } };
}

export function createWaterView() {
  const target = new THREE.WebGLRenderTarget(MIRROR_SIZE, MIRROR_SIZE, { type: THREE.HalfFloatType });
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    ...waterUniforms,
    ...windUniforms,
    ...wetUniforms,
    chop: { value: 0 },
    ice: { value: 0 },
    snowy: { value: 0 },
    rain: { value: 0 },
    murk: { value: 0 },
    reflecting: { value: 0 },
    daylight: { value: new THREE.Color() },
    sky: { value: new THREE.Color() },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color() },
    mirror: { value: target.texture },
    mirrorMatrix: { value: new THREE.Matrix4() },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, fog: true });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;

  const ripples = createRipples(uniforms.daylight);
  const group = new THREE.Group();
  group.add(mesh, ripples.mesh);

  let nextRipple = 0, last = 0, settled = false;

  function build(world) {
    const n = world.size, half = n / 2;
    const corner = (x, y) => drawnHeight(world.heights[y * (n + 1) + x]);
    // Follows the two triangles that each square of land is made of.
    const bedAt = (x, y, u, v) => (v > u
      ? corner(x, y) + v * (corner(x, y + 1) - corner(x, y)) + u * (corner(x + 1, y + 1) - corner(x, y + 1))
      : corner(x, y) + u * (corner(x + 1, y) - corner(x, y)) + v * (corner(x + 1, y + 1) - corner(x + 1, y)));
    const positions = [], beds = [], parts = [], flows = [];
    const add = (px, pz, bed, part, flow) => {
      // Clicks are matched against these heights, so they use the normal level.
      positions.push(px - half, part === 2 ? bed : WATER_LEVEL, pz - half);
      beds.push(bed);
      parts.push(part);
      flows.push(flow.x, flow.y);
    };
    const none = { x: 0, y: 0 };
    // Averaging at the corners keeps neighbouring squares moving together.
    const flowAt = new Map();
    const cornerFlow = (x, y) => {
      const key = y * (n + 1) + x;
      if (!flowAt.has(key)) flowAt.set(key, streamNear(world, x - 0.5, y - 0.5, 1.9) ?? none);
      return flowAt.get(key);
    };
    const wet = (x, y) => Math.min(corner(x, y), corner(x + 1, y), corner(x, y + 1), corner(x + 1, y + 1)) < WATER_LEVEL + 0.12;
    const side = (x0, y0, x1, y1) => {
      for (let k = 0; k < SPLIT; k++) {
        const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, corner(x0, y0) + (corner(x1, y1) - corner(x0, y0)) * t];
        const a = at(k / SPLIT), b = at((k + 1) / SPLIT);
        for (const [[px, pz, bed], part] of [[a, 2], [b, 2], [b, 1], [a, 2], [b, 1], [a, 1]]) add(px, pz, bed, part, none);
      }
    };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!inside(world, x, y) || !wet(x, y)) continue;
        const still = [[0, 0], [1, 0], [0, 1], [1, 1]].every(([i, j]) => cornerFlow(x + i, y + j) === none);
        const flow = (u, v) => {
          if (still) return none;
          const mix = (id) => (cornerFlow(x, y)[id] * (1 - u) + cornerFlow(x + 1, y)[id] * u) * (1 - v)
            + (cornerFlow(x, y + 1)[id] * (1 - u) + cornerFlow(x + 1, y + 1)[id] * u) * v;
          return { x: mix('x'), y: mix('y') };
        };
        const point = (i, j) => { const u = i / SPLIT, v = j / SPLIT; add(x + u, y + v, bedAt(x, y, u, v), 0, flow(u, v)); };
        for (let j = 0; j < SPLIT; j++) {
          for (let i = 0; i < SPLIT; i++) {
            point(i, j); point(i, j + 1); point(i + 1, j + 1);
            point(i, j); point(i + 1, j + 1); point(i + 1, j);
          }
        }
        if (!cellAt(world, x, y + 1)) side(x, y + 1, x + 1, y + 1);
        if (!cellAt(world, x, y - 1)) side(x + 1, y, x, y);
        if (!cellAt(world, x + 1, y)) side(x + 1, y + 1, x + 1, y);
        if (!cellAt(world, x - 1, y)) side(x, y, x, y + 1);
      }
    }
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', positions, 3], ['bed', beds, 1], ['part', parts, 1], ['flow', flows, 2]]) {
      mesh.geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    }
  }

  // Now and then a drinking animal or a passing fish disturbs the surface.
  function disturb(world, fishView) {
    const drinking = world.organisms.filter((o) => o.alive && o.state === 'drink');
    const swimming = world.fish.filter((o) => o.alive && o.state !== 'rest');
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    if (drinking.length && (Math.random() < 0.6 || !swimming.length)) {
      const { x, y } = pick(drinking);
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (!isWet(world, cellAt(world, x + dx, y + dy))) continue;
        ripples.add(x + 0.5 + dx * 0.7 - world.size / 2, y + 0.5 + dy * 0.7 - world.size / 2, 0.9);
        return;
      }
    } else if (swimming.length) {
      const fish = pick(swimming);
      const at = fishView.positionOf(fish.id);
      if (at && waterUniforms.waterHeight.value - at.y < 0.3) ripples.add(at.x, at.z, fish.state === 'flee' || fish.state === 'hunt' ? 1 : 0.5);
    }
  }

  // light: { sun, sky, ambient }, all as they are for this frame.
  function update(world, time, { wind, rain, murk, light, fishView, still }) {
    const dt = Math.max(0, Math.min(0.1, time - last));
    last = time;
    waterUniforms.waterTime.value = still ? 0 : time;
    const height = drawnLevel(world.water.level) + FILM;
    const now = waterUniforms.waterHeight.value;
    waterUniforms.waterHeight.value = settled ? now + (height - now) * Math.min(1, dt * 2) : height;
    settled = true;
    uniforms.chop.value = 0.006 + wind * wind * 0.05;
    ripples.setLift(0.01 + uniforms.chop.value);
    uniforms.rain.value += (rain - uniforms.rain.value) * Math.min(1, dt * 1.5);
    uniforms.ice.value += (world.water.ice - uniforms.ice.value) * (settled && last ? Math.min(1, dt) : 1);
    uniforms.snowy.value = world.weather.snow;
    uniforms.murk.value += (murk - uniforms.murk.value) * Math.min(1, dt);
    const { sun, sky, ambient } = light;
    uniforms.sky.value.copy(sky);
    uniforms.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity * 0.45);
    uniforms.sunDirection.value.subVectors(sun.position, sun.target.position).normalize();
    uniforms.daylight.value.copy(sun.color).multiplyScalar(sun.intensity * 0.2);
    uniforms.daylight.value.r += ambient * 0.22;
    uniforms.daylight.value.g += ambient * 0.24;
    uniforms.daylight.value.b += ambient * 0.26;
    waterUniforms.caustics.value = Math.min(1, sun.intensity / 3) * (0.6 + wind * 0.4);
    if (dt > 0 && !still && world.water.ice < 0.2 && time > nextRipple) {
      nextRipple = time + RIPPLE_EVERY;
      disturb(world, fishView);
    }
    if (time < nextRipple - 1) nextRipple = 0;
  }

  // Draws the land upside down into a small picture that the surface reflects.
  // hidden lists things too small to matter in a reflection.
  const mirrorCamera = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const flip = new THREE.Matrix4();
  const toTexture = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function reflect(renderer, scene, camera, hidden) {
    const height = waterUniforms.waterHeight.value;
    camera.updateMatrixWorld();
    // Mirrored twice, across the water and left to right, so that triangles
    // still face the camera. The second flip is undone when reading the picture.
    flip.makeScale(1, -1, 1).setPosition(0, 2 * height, 0);
    mirrorCamera.matrixAutoUpdate = false;
    mirrorCamera.matrixWorldAutoUpdate = false;
    mirrorCamera.matrixWorld.multiplyMatrices(flip, camera.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    mirrorCamera.matrixWorldInverse.copy(mirrorCamera.matrixWorld).invert();
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.mirrorMatrix.value.copy(toTexture).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);

    // Cuts off everything below the surface (Lengyel's oblique near plane).
    plane.set(new THREE.Vector3(0, 1, 0), -height + 0.02).applyMatrix4(mirrorCamera.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const { elements } = mirrorCamera.projectionMatrix;
    corner.set((Math.sign(clip.x) + elements[8]) / elements[0], (Math.sign(clip.y) + elements[9]) / elements[5], -1, (1 + elements[10]) / elements[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    elements[2] = clip.x;
    elements[6] = clip.y;
    elements[10] = clip.z + 1;
    elements[14] = clip.w;
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();

    const shown = [group, ...hidden].filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    for (const o of shown) o.visible = true;
    uniforms.reflecting.value = 1;
  }

  // Without reflections the water mirrors only the sky.
  const plainly = () => { uniforms.reflecting.value = 0; };

  return { group, plainly, daylight: uniforms.daylight, sky: uniforms.sky, surface: mesh, build, update, reflect, mirror: target, ripple: (x, z, strength) => ripples.add(x, z, strength), reset: () => { settled = false; } };
}
