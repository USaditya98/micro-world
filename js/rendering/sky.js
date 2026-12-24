import * as THREE from 'three';
import { cloudOf } from '../simulation/weather.js';
import { createClouds } from './clouds.js';
import { wetUniforms } from './wet.js';
import { WIND_DIRECTION } from './wind.js';

const STARS = 2200;
const FAR = 240;
// Days from one full moon to the next: one season.
const MOON_DAYS = 15;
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
export function createSky({ detail }) {
  const clouds = createClouds({ detail });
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

  const towards = new THREE.Vector3(), sunWay = new THREE.Vector3();

  // night: how dark it is, 0 to 1. sky: the colour behind everything.
  function update(world, dt, time, { camera, sun, night, gloom, wind, sky, flash, still, dots, menu }) {
    dome.position.copy(camera.position);
    stars.material.uniforms.shown.value = night * Math.max(0, 1 - gloom * 1.15);
    stars.material.uniforms.time.value = still ? 0 : time;
    stars.material.uniforms.dots.value = dots;
    // Drawn lower than the light really comes from, or they would never be in view.
    sunWay.subVectors(sun.position, sun.target.position).normalize();
    towards.copy(sunWay);
    towards.y = Math.max(0, towards.y) * 0.075 - 0.015;
    towards.normalize();
    for (const [body, shown] of [[sunDisc, Math.max(0, 1 - night * 2) * Math.max(0, 1 - gloom * 1.1)], [moon, Math.max(0, night * 2 - 1) * Math.max(0, 1 - gloom)]]) {
      body.position.copy(towards).multiplyScalar(FAR * 0.95);
      body.quaternion.copy(camera.quaternion);
      body.material.uniforms.shown.value = shown;
      body.visible = shown > 0.01;
    }
    sunDisc.material.uniforms.tint.value.copy(sun.color);
    phase.value = ((world.clock.day + world.clock.hour / 24) / MOON_DAYS) * Math.PI * 2;

    clouds.update(world, dt, time, { camera, sun, sunWay, sky, night, gloom, wind, flash, still, menu });
    // Shadows of clouds gliding over the land. Under a grey sky there are none.
    if (!still) wetUniforms.cloudDrift.value.addScaledVector(WIND_DIRECTION, -dt * (0.03 + wind * 0.13));
    wetUniforms.cloudShade.value = (1 - night) * Math.max(0, 1 - gloom * 1.1);
    wetUniforms.cloudCover.value = cloudOf(world.weather);
  }

  return { clouds: clouds.group, dome, update, reset: clouds.reset };
}
