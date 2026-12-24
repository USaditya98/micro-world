import * as THREE from 'three';
import { landBounds } from '../world/grid.js';
import { merge } from './models.js';
import { wetUniforms } from './wet.js';
import { WIND_DIRECTION } from './wind.js';

const STARS = 2200;
const FAR = 240;
const CLOUDS = 30;
// Days from one full moon to the next: one season.
const MOON_DAYS = 15;
// How many clouds each weather brings, and how dark they are, from 0 to 1.
const COVER = { sunny: [0.5, 0], drought: [0.06, 0], cloudy: [0.75, 0.25], rain: [0.95, 0.6], storm: [1, 1] };

const puff = (r, x, y, z, flat = 0.62) => [new THREE.IcosahedronGeometry(r, 1).scale(1.25, flat, 1), '#ffffff', x, y, z];
const SHAPES = [
  merge([puff(1.5, 0, 0, 0), puff(1.1, 1.6, -0.15, 0.3), puff(1, -1.6, -0.2, -0.2), puff(0.9, 0.5, 0.6, -0.3), puff(0.7, 2.6, -0.3, -0.1)]),
  merge([puff(1.2, 0, 0, 0), puff(1.3, 1.5, 0.15, -0.2), puff(0.8, -1.3, -0.2, 0.3), puff(0.8, 2.9, -0.15, 0.2)]),
];

// A disc that always faces the camera, far behind everything else.
function disc(size, fragment, uniforms = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({
    uniforms: { shown: { value: 0 }, tint: { value: new THREE.Color('#ffffff') }, ...uniforms },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 2.0 / ' + size.toFixed(1) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float shown; uniform vec3 tint; uniform float phase; varying vec2 vAt;\n${fragment}`,
    transparent: true, depthWrite: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return mesh;
}

// Clouds, stars, the sun and the moon. The sun and moon stand where the light
// comes from.
export function createSky() {
  const group = new THREE.Group();
  const dome = new THREE.Group();

  const spots = [], bright = [];
  for (let i = 0; i < STARS; i++) {
    const y = Math.random() * 2 - 1, turn = Math.random() * 6.283, r = Math.sqrt(1 - y * y);
    spots.push(Math.cos(turn) * r * FAR, y * FAR, Math.sin(turn) * r * FAR);
    bright.push(0.4 + Math.random() ** 3 * 0.6);
  }
  const stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setAttribute('bright', new THREE.Float32BufferAttribute(bright, 1)),
    new THREE.ShaderMaterial({
      uniforms: { shown: { value: 0 }, time: { value: 0 }, dots: { value: 1 } },
      vertexShader: `
        attribute float bright; uniform float time; uniform float dots; varying float vBright;
        void main() {
          vBright = bright * (0.8 + 0.2 * sin(time * (1.0 + bright * 2.0) + position.x));
          gl_PointSize = (1.6 + bright * 2.8) * dots;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float shown; varying float vBright;
        void main() { gl_FragColor = vec4(0.93, 0.95, 1.0, shown * vBright * smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5))); }`,
      transparent: true, depthWrite: false,
    }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = -3;
  const sunDisc = disc(70, `
    void main() {
      float r = length(vAt);
      float solid = smoothstep(0.25, 0.235, r) + 0.35 * pow(max(0.0, 1.0 - r), 3.0);
      gl_FragColor = vec4(mix(tint, vec3(1.0, 0.98, 0.9), smoothstep(0.3, 0.0, r) * 0.6), min(1.0, solid) * shown);
      #include <colorspace_fragment>
    }`);
  const phase = { value: 0 };
  const moon = disc(40, `
    void main() {
      vec2 p = vAt / 0.42;
      float r = length(p);
      // Lit from one side, further round each night.
      float lit = 0.0;
      if (r < 1.0) {
        vec3 n = vec3(p, sqrt(1.0 - r * r));
        lit = smoothstep(-0.05, 0.08, dot(n, vec3(sin(phase), 0.0, cos(phase))));
        float marks = smoothstep(0.32, 0.22, length(p - vec2(-0.3, 0.3))) + smoothstep(0.22, 0.14, length(p - vec2(0.35, -0.1))) + smoothstep(0.26, 0.17, length(p - vec2(-0.1, -0.45)));
        lit *= 1.0 - 0.13 * marks;
      }
      float glow = 0.16 * pow(max(0.0, 1.0 - length(vAt)), 2.0) * (0.3 + 0.7 * max(0.0, cos(phase) * 0.5 + 0.5));
      float solid = smoothstep(1.0, 0.96, r) * max(lit, 0.07);
      gl_FragColor = vec4(tint, max(solid, glow) * shown);
      #include <colorspace_fragment>
    }`, { phase });
  moon.material.uniforms.tint.value.set('#eef2ff');
  dome.add(stars, sunDisc, moon);

  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, transparent: true, fog: false, emissive: '#aab6bf', emissiveIntensity: 0.4 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float solid;\nvarying float vSolid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSolid = solid;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSolid;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vSolid < 0.01) discard;\ndiffuseColor.a *= vSolid;');
  };
  const each = CLOUDS / SHAPES.length;
  const meshes = SHAPES.map((shape) => {
    const geometry = shape.clone().setAttribute('solid', new THREE.InstancedBufferAttribute(new Float32Array(each), 1));
    const mesh = new THREE.InstancedMesh(geometry, material, each);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  // Each cloud passes to one side of the land, so none hides it. Every other one
  // floats low, where it can be seen from above.
  const clouds = Array.from({ length: CLOUDS }, (_, i) => ({
    along: Math.random() * 2 - 1, side: (i % 4 < 2 ? 1 : -1) * (1.55 + Math.random() * 1.1), high: i % 2 ? Math.random() * 9 - 7 : 5 + Math.random() * 13,
    size: 1.1 + Math.random() * 1.5, turn: Math.random() * 6.28, needs: (i + 0.5) / CLOUDS, shown: 0, speed: 0.8 + Math.random() * 0.4,
  }));
  const dummy = new THREE.Object3D();
  const away = new THREE.Vector3(), towards = new THREE.Vector3();
  let cover = null, dark = 0;

  // light: how bright the sky is by day, 0 to 1. night: how dark, 0 to 1.
  function update(world, dt, time, { camera, sun, night, gloom, wind, still, dots }) {
    dome.position.copy(camera.position);
    const { type } = world.weather;
    const [wanted, darkness] = COVER[type];
    if (cover === null) { cover = wanted; dark = darkness; }
    const ease = Math.min(1, dt * 0.4);
    cover += (wanted - cover) * ease;
    dark += (darkness - dark) * ease;

    stars.material.uniforms.shown.value = night * Math.max(0, 1 - gloom * 1.15);
    stars.material.uniforms.time.value = still ? 0 : time;
    stars.material.uniforms.dots.value = dots;
    // Drawn lower than the light really comes from, or they would never be in view.
    towards.subVectors(sun.position, sun.target.position).normalize();
    towards.y = Math.max(0, towards.y) * 0.075 - 0.015;
    towards.normalize();
    for (const [body, shown] of [[sunDisc, (1 - night) * Math.max(0, 1 - gloom * 1.1)], [moon, night * Math.max(0, 1 - gloom)]]) {
      body.position.copy(towards).multiplyScalar(FAR * 0.95);
      body.quaternion.copy(camera.quaternion);
      body.material.uniforms.shown.value = shown;
      body.visible = shown > 0.01;
    }
    sunDisc.material.uniforms.tint.value.copy(sun.color);
    phase.value = ((world.clock.day + world.clock.hour / 24) / MOON_DAYS) * Math.PI * 2;

    const { x, y, radius } = landBounds(world);
    const middleX = x - world.size / 2, middleZ = y - world.size / 2;
    const span = radius * 2.6;
    material.color.setRGB(1, 1, 1).lerp(dummy.userData.dark ??= new THREE.Color('#6e7a86'), dark);
    material.emissiveIntensity = 0.42 * (1 - night * 0.8) * (1 - dark * 0.45);
    away.set(camera.position.x - middleX, 0, camera.position.z - middleZ);
    const far = Math.max(1, away.length());
    clouds.forEach((cloud, i) => {
      if (!still) cloud.along += (dt * (0.25 + wind * 1.7) * cloud.speed) / span;
      if (cloud.along > 1) cloud.along -= 2;
      cloud.shown += ((cloud.needs < cover ? 1 : 0) - cloud.shown) * (dt ? ease : 1);
      const side = cloud.side * radius;
      const at = cloud.along * span;
      const px = middleX + WIND_DIRECTION.x * at - WIND_DIRECTION.y * side, pz = middleZ + WIND_DIRECTION.y * at + WIND_DIRECTION.x * side;
      // Fades at both ends of its way, and wherever it would hang between the
      // camera and the land.
      const ends = Math.min(1, (1 - Math.abs(cloud.along)) * 5);
      const before = ((px - middleX) * away.x + (pz - middleZ) * away.z) / far / radius;
      const clear = THREE.MathUtils.clamp((0.55 - before) * 2.5, 0, 1);
      const mesh = meshes[i % SHAPES.length], k = Math.floor(i / SHAPES.length);
      dummy.position.set(px, cloud.high + radius * 0.12, pz);
      dummy.rotation.y = cloud.turn;
      dummy.scale.setScalar(cloud.size * (0.55 + radius / 45));
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      mesh.geometry.attributes.solid.setX(k, cloud.shown * ends * clear * 0.94);
    });
    for (const mesh of meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.solid.needsUpdate = true;
    }
    // Shadows of clouds gliding over the land. Under a grey sky there are none.
    if (!still) wetUniforms.cloudDrift.value.addScaledVector(WIND_DIRECTION, -dt * (0.03 + wind * 0.13));
    wetUniforms.cloudShade.value = (type === 'drought' ? 0.2 : 1) * (1 - night) * Math.max(0, 1 - gloom * 1.4);
  }

  return { clouds: group, dome, update, reset: () => { cover = null; for (const cloud of clouds) cloud.shown = 0; } };
}
