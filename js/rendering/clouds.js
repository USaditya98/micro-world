import * as THREE from 'three';
import { cloudKinds, cloudOf } from '../simulation/weather.js';
import { landBounds } from '../world/grid.js';
import { WIND_DIRECTION } from './wind.js';

// Clouds are heaps of uneven balls with a flat base. All of them are one mesh: the
// graphics card places, grows and lights every ball, and only one position and a few
// numbers for each cloud change from frame to frame.

const KINDS = {
  cumulus: { count: 15, balls: 12, low: [6, 14], under: [-8, 1], size: [1.3, 2.5], speed: 1 },
  stratus: { count: 17, balls: 13, low: [6, 13], under: [-5, 3], size: [2.2, 3.5], speed: 0.8 },
  cumulonimbus: { count: 6, balls: 36, low: [2, 5], under: [-6, -2], size: [2.2, 3], speed: 0.65 },
};
const WISPS = 7;
const RAYS = 11;
const TURN = Math.PI * 2;
const between = ([a, b]) => a + Math.random() * (b - a);

// Each ball: [x, y, z, radius, flatness, when it appears]. Sizes are for a small cloud.
function ballsOf(kind, count) {
  const balls = [];
  for (let i = 0; i < count; i++) {
    const t = i / count, angle = i * 2.39996 + Math.random() * 0.6;
    if (kind === 'cumulus') {
      const out = Math.sqrt(t) * 2.1;
      const r = (1.12 - t * 0.55) * (0.85 + Math.random() * 0.3);
      balls.push([Math.cos(angle) * out * 1.25, r * 0.45 + (1 - t) * 0.75 * Math.random(), Math.sin(angle) * out * 0.8, r, 0.85, t]);
    } else if (kind === 'stratus') {
      const out = Math.sqrt(t) * 3.4;
      balls.push([Math.cos(angle) * out * 1.35, 0.12 + Math.random() * 0.2, Math.sin(angle) * out * 0.8, 1.35 - t * 0.4, 0.34, t]);
    } else if (i < 12) {
      // A broad dark base, a tower, and a top that the wind spreads out.
      const out = Math.sqrt(i / 12) * 2.3;
      balls.push([Math.cos(angle) * out, 0.35 + Math.random() * 0.3, Math.sin(angle) * out, 1.05 - (i / 12) * 0.25, 0.8, (i / 12) * 0.5]);
    } else if (i < 25) {
      const up = (i - 12) / 13, out = (1.3 - up * 0.3) * Math.random();
      balls.push([Math.cos(angle) * out + up * 0.35, 0.9 + up * 3.3, Math.sin(angle) * out, 1.3 - up * 0.2, 0.95, 0.3 + up * 0.5]);
    } else {
      const far = (i - 25) / 11;
      balls.push([far * 3.6 - 0.6, 4.3 + far * 0.35 + Math.random() * 0.15, (Math.random() - 0.5) * 2 * (0.8 + far * 0.8), 1.45 - far * 0.75, 0.5 - far * 0.15, 0.75 + far * 0.25]);
    }
  }
  return balls;
}

const LIGHT = `
  uniform vec3 sunWay;
  uniform vec3 sunTint;
  uniform vec3 skyTint;
  uniform float day;
  uniform float gloom;
  uniform float flash;`;

export function createClouds({ detail }) {
  const group = new THREE.Group();
  const clouds = [];
  const spots = [], shapes = [];
  for (const [kind, { count, balls, low, under, size, speed }] of Object.entries(KINDS)) {
    for (let i = 0; i < count; i++) {
      const at = clouds.length;
      clouds.push({
        kind, needs: (i + 0.35) / count, shown: 0,
        along: ((i + Math.random()) / count) * 2 - 1,
        // They pass beside the land, so none hides it. Every other one floats low,
        // where it can be seen from above.
        side: (i % 4 < 2 ? 1 : -1) * (1.45 + Math.random() * 1.5), high: between(i % 2 ? under : low), size: between(size),
        turn: kind === 'cumulonimbus' ? 0 : Math.random() * 1.2 - 0.6, speed: speed * (0.85 + Math.random() * 0.3),
      });
      for (const [x, y, z, r, flat, order] of ballsOf(kind, balls)) {
        spots.push(x, y, z, r);
        shapes.push(flat, order, at, Math.random() * 100);
      }
    }
  }
  const total = clouds.length;
  const places = Array.from({ length: total }, () => new THREE.Vector4());
  // For each cloud: how far it has formed, how dark it is, its turn, and its height.
  const states = Array.from({ length: total }, () => new THREE.Vector4());
  const uniforms = {
    places: { value: places }, states: { value: states }, time: { value: 0 },
    sunWay: { value: new THREE.Vector3(0, 1, 0) }, sunTint: { value: new THREE.Color() }, skyTint: { value: new THREE.Color() },
    day: { value: 1 }, gloom: { value: 0 }, flash: { value: 0 },
  };

  const ball = new THREE.IcosahedronGeometry(1, detail > 0.7 ? 2 : 1);
  const heap = new THREE.InstancedBufferGeometry();
  heap.setAttribute('position', ball.getAttribute('position'));
  heap.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4));
  heap.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 4));
  heap.instanceCount = spots.length / 4;
  const heaps = new THREE.Mesh(heap, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec4 spot;
      attribute vec4 shape;
      uniform vec4 places[${total}];
      uniform vec4 states[${total}];
      uniform float time;
      varying vec3 vSpot;
      varying vec3 vRound;
      varying float vHigh;
      varying float vDark;
      varying float vSeed;
      void main() {
        int own = int(shape.z + 0.5);
        vec4 place = places[own], state = states[own];
        // Clouds form ball by ball from the middle, and thin out the same way.
        float grown = smoothstep(shape.y * 0.7, shape.y * 0.7 + 0.3, state.x);
        if (grown < 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        vec3 p = position;
        float seed = shape.w;
        // Lumps that slowly roll and change.
        float lump = sin(p.x * 3.1 + seed + time * 0.11) * sin(p.y * 3.7 - seed * 1.3) * sin(p.z * 3.3 + seed * 0.7 - time * 0.09)
          + 0.5 * sin(p.x * 6.3 - seed) * sin(p.y * 5.9 + seed + time * 0.13) * sin(p.z * 6.7 + seed);
        float r = spot.w * grown * (1.0 + 0.3 * lump) * (1.0 + 0.05 * sin(time * 0.2 + seed));
        vec3 local = vec3(spot.x, spot.y, spot.z) * (0.55 + 0.45 * grown) + p * vec3(r, r * shape.x, r);
        // The base is flat, where the air is just cold enough.
        if (local.y < 0.0) local.y *= 0.1;
        float c = cos(state.z), s = sin(state.z);
        vRound = normalize(vec3(c * p.x - s * p.z, p.y / shape.x, s * p.x + c * p.z));
        local.xz = mat2(c, s, -s, c) * local.xz;
        vHigh = clamp(local.y / state.w, 0.0, 1.0);
        vDark = state.y;
        vSeed = seed;
        vSpot = place.xyz + local * place.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(vSpot, 1.0);
      }`,
    fragmentShader: `
      ${LIGHT}
      varying vec3 vSpot;
      varying vec3 vRound;
      varying float vHigh;
      varying float vDark;
      varying float vSeed;
      void main() {
        vec3 facet = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
        // Faceted like everything else here, but softened.
        vec3 n = normalize(mix(normalize(vRound), facet, 0.4));
        vec3 look = normalize(cameraPosition - vSpot);
        float facing = 0.5 + 0.5 * dot(n, sunWay);
        // Light scatters through the thin tops and fades towards the thick base.
        float lit = smoothstep(0.1, 0.95, facing) * (0.55 + 0.45 * vHigh);
        lit *= 1.0 - vDark * (0.88 - 0.5 * vHigh);
        vec3 bright = mix(vec3(1.0), sunTint, 0.6) * 1.03;
        vec3 shade = mix(skyTint, vec3(0.72, 0.77, 0.84), 0.45) * 0.86;
        float low = 1.0 - smoothstep(0.35, 0.75, sunWay.y);
        shade = mix(shade, vec3(0.5, 0.4, 0.55), low * 0.45 * day);
        shade = mix(shade, vec3(0.085, 0.105, 0.14), vDark * (0.95 - 0.35 * vHigh));
        vec3 colour = mix(shade, bright, lit * (1.0 - 0.45 * gloom * (1.0 - vHigh)));
        // Low sun sets the sides that face it on fire.
        colour += sunTint * low * 0.22 * smoothstep(0.55, 1.0, facing) * day;
        // A silver lining, when the sun is behind.
        float through = pow(max(0.0, dot(-look, sunWay)), 5.0) * pow(1.0 - abs(dot(n, look)), 2.0);
        colour += sunTint * through * 0.8 * (1.0 - vDark * 0.7);
        colour *= 1.0 - 0.3 * vDark;
        // By night only the moon and the glow of the sky are left.
        colour *= mix(0.06, 1.0, day) * mix(vec3(0.75, 0.88, 1.25), vec3(1.0), day);
        // Lightning lights storm clouds from inside.
        float inside = 0.35 + 0.65 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(vSeed * 9.0));
        colour += vec3(0.72, 0.76, 1.0) * flash * inside * (0.3 + 0.8 * vDark);
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  heaps.frustumCulled = false;
  group.add(heaps);

  // Cirrus: thin curved threads of ice, high up and stretched along the wind.
  const strand = { position: [], along: [] };
  for (let k = 0; k < 9; k++) {
    const z = (k - 4) * 0.42 + (Math.random() - 0.5) * 0.3, long = 3 + Math.random() * 4, start = -long / 2 + (Math.random() - 0.5) * 2.5, hook = 0.3 + Math.random() * 0.9, wide = 0.1 + Math.random() * 0.24;
    const point = (t, side) => [start + t * long, Math.sin(t * 2.2) * 0.12, z + hook * t * t * t + side * wide * (0.3 + Math.sin(t * Math.PI))];
    for (let i = 0; i < 10; i++) {
      for (const [t, side] of [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]]) {
        strand.position.push(...point(t / 10, side));
        strand.along.push(t / 10, side);
      }
    }
  }
  const threads = new THREE.InstancedBufferGeometry();
  threads.setAttribute('position', new THREE.Float32BufferAttribute(strand.position, 3));
  threads.setAttribute('along', new THREE.Float32BufferAttribute(strand.along, 2));
  const wispAt = new THREE.InstancedBufferAttribute(new Float32Array(WISPS * 4), 4), wispSeen = new THREE.InstancedBufferAttribute(new Float32Array(WISPS), 1);
  threads.setAttribute('place', wispAt);
  threads.setAttribute('seen', wispSeen);
  threads.instanceCount = WISPS;
  const wind = { value: WIND_DIRECTION };
  const cirrus = new THREE.Mesh(threads, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, wind },
    vertexShader: `
      attribute vec2 along; attribute vec4 place; attribute float seen;
      uniform vec2 wind; varying vec2 vAlong; varying float vSeen; varying vec3 vSpot;
      void main() {
        vAlong = along; vSeen = seen;
        vec3 p = position * place.w;
        vSpot = place.xyz + vec3(wind.x * p.x - wind.y * p.z, p.y, wind.y * p.x + wind.x * p.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vSpot, 1.0);
      }`,
    fragmentShader: `
      ${LIGHT}
      varying vec2 vAlong; varying float vSeen; varying vec3 vSpot;
      void main() {
        float a = sin(vAlong.x * 3.14159) * (1.0 - vAlong.y * vAlong.y);
        a *= 0.7 + 0.3 * sin(vAlong.x * 23.0 + vSpot.z * 2.0);
        vec3 colour = mix(vec3(1.0), sunTint, 0.65) * mix(vec3(0.24, 0.3, 0.42), vec3(1.05), day);
        gl_FragColor = vec4(colour, a * 0.55 * vSeen);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  cirrus.frustumCulled = false;
  cirrus.renderOrder = 1;
  group.add(cirrus);
  const wisps = Array.from({ length: WISPS }, (_, i) => ({ along: ((i + Math.random()) / WISPS) * 2 - 1, side: (i % 2 ? 1 : -1) * (1.25 + Math.random() * 1.4), high: 15 + Math.random() * 8, size: 1.7 + Math.random() * 1.3, needs: (i + 0.5) / WISPS, shown: 0 }));

  // Beams of light through the gaps between the clouds.
  const beam = new THREE.InstancedBufferGeometry();
  beam.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  beam.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAYS * 4 }, Math.random), 4));
  beam.instanceCount = RAYS;
  const beams = { strength: { value: 0 }, area: { value: new THREE.Vector4() }, drift: { value: 0 } };
  const rays = new THREE.Mesh(beam, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...beams, wind },
    vertexShader: `
      attribute vec4 seed;
      uniform vec4 area; uniform float drift; uniform float time; uniform vec2 wind; uniform vec3 sunWay;
      varying vec2 vAt; varying float vOwn;
      void main() {
        vAt = position.xy;
        // They wander over the land with the gaps above them.
        float way = fract(seed.x + drift * (0.7 + seed.z * 0.6));
        vec2 across = vec2(-wind.y, wind.x);
        vec2 ground = area.xy + (wind * (way * 2.0 - 1.0) + across * (seed.y * 1.7 - 0.85)) * area.z;
        vOwn = sin(way * 3.14159) * (0.55 + 0.45 * sin(time * 0.23 + seed.w * 6.283));
        vec3 spot = vec3(ground.x, -0.5, ground.y) + sunWay * position.y * area.w;
        vec3 side = normalize(cross(sunWay, cameraPosition - spot));
        spot += side * position.x * (0.9 + seed.z * 2.1) * (1.0 - position.y * 0.35);
        gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sunTint; uniform float strength; varying vec2 vAt; varying float vOwn;
      void main() {
        float a = pow(1.0 - vAt.x * vAt.x, 2.0) * smoothstep(0.0, 0.12, vAt.y) * pow(1.0 - vAt.y, 0.8);
        gl_FragColor = vec4(mix(vec3(1.0, 0.97, 0.88), sunTint, 0.6), a * max(0.0, vOwn) * strength);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  rays.frustumCulled = false;
  rays.renderOrder = 6;
  group.add(rays);

  const away = new THREE.Vector3();
  let fresh = true, dark = 0;

  // sunWay points to where the light comes from. flash is lightning, from 0 to 1.
  function update(world, dt, time, { camera, sun, sunWay, sky, night, gloom, wind: blowing, flash, still, menu }) {
    const { weather, clock } = world;
    const kinds = cloudKinds(weather, clock.hour), cloud = cloudOf(weather);
    const { x, y, radius } = landBounds(world);
    const middleX = x - world.size / 2, middleZ = y - world.size / 2, span = radius * 2.6, scale = 0.55 + radius / 45;
    const ease = fresh ? 1 : Math.min(1, dt * 0.35);
    dark += (Math.max(0, cloud - 0.45) / 0.55 - dark) * ease;
    uniforms.time.value = still ? 0 : time;
    uniforms.sunWay.value.copy(sunWay);
    uniforms.sunTint.value.copy(sun.color);
    uniforms.skyTint.value.copy(sky);
    uniforms.day.value = 1 - night;
    uniforms.gloom.value = gloom;
    uniforms.flash.value = flash;
    away.set(camera.position.x - middleX, 0, camera.position.z - middleZ);
    const far = Math.max(1, away.length());
    // Moves something along with the wind, and tells how much of it may be seen: less at
    // both ends of its way, and none where it would hang between the camera and the land.
    const travel = (o, speed) => {
      if (!still) o.along += (dt * (0.25 + blowing * 1.7) * speed) / span;
      if (o.along > 1) o.along -= 2;
      const side = o.side * radius, at = o.along * span;
      if (menu) {
        // The start screen looks one way, over the hills behind the lake.
        o.x = at;
        o.z = middleZ - radius * (1.1 + Math.abs(o.side) * 0.7);
        return Math.min(1, (1 - Math.abs(o.along)) * 5);
      }
      o.x = middleX + WIND_DIRECTION.x * at - WIND_DIRECTION.y * side;
      o.z = middleZ + WIND_DIRECTION.y * at + WIND_DIRECTION.x * side;
      const before = ((o.x - middleX) * away.x + (o.z - middleZ) * away.z) / far / radius;
      return Math.min(1, (1 - Math.abs(o.along)) * 5) * THREE.MathUtils.clamp((0.55 - before) * 2.5, 0, 1);
    };
    clouds.forEach((one, i) => {
      const seen = travel(one, one.speed);
      const wanted = THREE.MathUtils.clamp(((menu && one.kind === 'cumulus' ? 0.9 : kinds[one.kind]) - one.needs) * 4 + 0.5, 0, 1);
      one.shown += (wanted - one.shown) * ease;
      // Fuller skies have larger, lower clouds, which run into each other.
      const size = one.size * scale * (0.85 + cloud * 0.45);
      places[i].set(one.x, menu ? 17 + (i % 6) * 2.4 : one.high * (1.1 - cloud * 0.3) + radius * 0.12, one.z, size);
      states[i].set(one.shown * seen, Math.min(1, dark * (one.kind === 'cumulonimbus' ? 1.25 : 0.8) + (one.kind === 'cumulonimbus' ? 0.25 : 0)), one.turn - Math.atan2(WIND_DIRECTION.y, WIND_DIRECTION.x) * -1, one.kind === 'cumulonimbus' ? 5.2 : one.kind === 'cumulus' ? 1.9 : 0.6);
    });
    wisps.forEach((wisp, i) => {
      const seen = travel(wisp, 1.3);
      wisp.shown += (THREE.MathUtils.clamp((kinds.cirrus - wisp.needs) * 4 + 0.5, 0, 1) - wisp.shown) * ease;
      wispAt.setXYZW(i, wisp.x, wisp.high + radius * 0.12, wisp.z, wisp.size * scale);
      wispSeen.setX(i, wisp.shown * seen);
    });
    wispAt.needsUpdate = wispSeen.needsUpdate = true;

    // Beams need both gaps and clouds, and show best when the sun is low.
    const gaps = Math.max(0, 1 - Math.abs(cloud - 0.48) / 0.32);
    beams.strength.value += (gaps * (1 - night) * (0.1 + 0.13 * (1 - THREE.MathUtils.smoothstep(sunWay.y, 0.45, 0.9))) - beams.strength.value) * ease;
    rays.visible = !menu && beams.strength.value > 0.004;
    beams.area.value.set(middleX, middleZ, radius * 0.85, 20 + radius * 0.3);
    if (!still) beams.drift.value = (beams.drift.value + (dt * (0.25 + blowing * 1.7)) / span) % 1000;
    fresh = false;
  }

  return { group, update, reset: () => { fresh = true; } };
}
