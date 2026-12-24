import * as THREE from 'three';
import { WIND } from '../data/trees.js';
import { windOf } from '../simulation/weather.js';
import { landBounds } from '../world/grid.js';
import { contactUniforms } from './contact.js';
import { wetPlants, wetUniforms } from './wet.js';

export const WIND_DIRECTION = new THREE.Vector2(WIND.x, WIND.y);

// Shared with the water, so that one gust moves the trees, the grass and the waves.
export const windUniforms = {
  windPhase: { value: 0 },
  windStrength: { value: 0 },
  windDirection: { value: WIND_DIRECTION },
};

// Makes instanced plants bend with the wind, more towards the top. The bend is
// worked out on the graphics card, so it costs the same for one tree or hundreds.
// flutter shakes leaves on top of that. Low plants also give way to animals.
export function swayInWind(material, flex, { flutter = 0, low = false } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, windUniforms, contactUniforms, { landSize: wetUniforms.landSize });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float windPhase;
        uniform float windStrength;
        uniform vec2 windDirection;
        ${low ? 'uniform sampler2D treadMap;\nuniform float landSize;\nvarying float vTall;' : ''}
        varying vec3 vWet;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
          // Gusts roll across the land, with a quicker flutter on top.
          float gust = 0.55 + 0.45 * sin(windPhase - dot(root.xz, windDirection) * 0.35);
          float flutter = 0.22 * sin(windPhase * 2.7 + root.x * 3.1 + root.z * 2.3);
          float bend = ${flex.toFixed(3)} * windStrength * (gust + flutter) * position.y * position.y;
          // Plants are turned at random, but all lean the same way.
          vec3 lean = vec3(windDirection.x, 0.0, windDirection.y) * mat3(instanceMatrix);
          float size = length(instanceMatrix[1].xyz);
          transformed += lean * bend / max(size, 0.001);
          transformed += ${flutter.toFixed(3)} * (0.25 + windStrength) * sin(windPhase * vec3(4.1, 5.3, 4.7) + root.xzx * 5.0 + position.yzx * 6.0);
          ${low ? `vTall = clamp(position.y * 4.5, 0.0, 1.0);
          vec3 trod = texture2D(treadMap, root.xz / landSize + 0.5).xyz;
          vec2 aside = (trod.xy * 2.0 - 1.0) * trod.z;
          transformed.y *= 1.0 - 0.6 * trod.z;
          transformed += vec3(aside.x, 0.0, aside.y) * mat3(instanceMatrix) / max(size, 0.001) * position.y * 1.3;` : ''}
          vWet = (instanceMatrix * vec4(position, 1.0)).xyz;
        #endif`);
    // Shadows stay the same when wet.
    if (material.isMeshStandardMaterial) wetPlants(shader, 'vWet');
    // Less light gets down between the blades.
    if (low) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTall;\nuniform sampler2D shadeMap;')
        .replace('#include <roughnessmap_fragment>', 'diffuseColor.rgb *= mix(0.66, 1.06, vTall) * (1.0 - 0.8 * texture2D(shadeMap, vWet.xz / landSize + 0.5).r);\n#include <roughnessmap_fragment>');
    }
  };
  material.customProgramCacheKey = () => `wind${material.type}${flex}-${flutter}-${low}`;
  return material;
}

// Moves the parts of a tree, whose shapes come from tree-shapes.js. The trunk bends
// slowly and only in strong wind, limbs swing by themselves, and leaves shiver in the
// lightest breeze. look is what the tree is like now: how much of its leaves and how
// many of its limbs it has, how thick its wood is, and a number of its own.
export function moveTree(material, { leafy }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, windUniforms, { wetness: wetUniforms.wetness, raining: wetUniforms.raining });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 core;
        attribute vec3 base;
        attribute vec2 part;
        attribute vec4 look;
        uniform float windPhase;
        uniform float windStrength;
        uniform vec2 windDirection;
        uniform float wetness;
        uniform float raining;
        varying vec3 vWet;`)
      .replace('#include <begin_vertex>', `
        float loose = part.y;
        float grown = smoothstep(part.x * 0.8, part.x * 0.8 + 0.2, look.y);
        ${leafy
    ? 'float size = grown * smoothstep(part.x * 0.75, part.x * 0.75 + 0.25, look.x);'
    : 'float size = look.z * (0.35 + 0.65 * grown);'}
        vec3 transformed = mix(base, core, grown) + (position - core) * size;
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
          vWet = (instanceMatrix * vec4(transformed, 1.0)).xyz;
          float tall = max(length(instanceMatrix[1].xyz), 0.001);
          vec3 lean = vec3(windDirection.x, 0.0, windDirection.y) * mat3(instanceMatrix) / tall;
          // Gusts roll across the land.
          float gust = 0.55 + 0.45 * sin(windPhase - dot(root.xz, windDirection) * 0.35);
          float sway = 0.2 * sin(windPhase * 1.9 + look.w);
          float bend = 0.045 * windStrength * (0.3 + 0.7 * windStrength) * (gust + sway) / look.z;
          float up = transformed.y;
          float own = look.w + core.x * 2.3 + core.z * 3.1 + core.y * 1.7;
          vec3 swing = lean * (0.6 * gust + 0.5 * sin(windPhase * 2.3 + own));
          swing.y += 0.45 * sin(windPhase * 1.9 + own * 1.3);
          transformed += lean * bend * up * up;
          transformed.y -= bend * bend * up * up * up * 0.5;
          transformed += swing * loose * 0.11 * windStrength;
          // Wet leaves are heavy and hang down.
          transformed.y -= loose * wetness * 0.07 * grown;
          ${leafy ? `float shiver = 0.012 + 0.032 * sqrt(windStrength) + 0.03 * raining;
          transformed += shiver * size * sin(windPhase * vec3(4.1, 5.3, 4.7) + own * 2.0 + position.yzx * 7.0);` : ''}
        #endif`);
    if (material.isMeshStandardMaterial) wetPlants(shader, 'vWet');
  };
  material.customProgramCacheKey = () => `tree${material.type}${leafy}`;
  return material;
}

// How far the wind pushes something this high in a tree, as the graphics card does it.
export function pushedBy(x, z, up, girth, phase) {
  const strength = windUniforms.windStrength.value, at = windUniforms.windPhase.value;
  const gust = 0.55 + 0.45 * Math.sin(at - (x * WIND.x + z * WIND.y) * 0.35) + 0.2 * Math.sin(at * 1.9 + phase);
  return (0.045 * strength * (0.3 + 0.7 * strength) * gust * up * up) / girth;
}

const STREAKS = 16;
const LENGTH = 7;
const SEGMENTS = 14;

// The wind itself: its strength now, and pale streaks that show the gusts.
export function createWind() {
  const group = new THREE.Group();
  const streaks = Array.from({ length: STREAKS }, (_, i) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(LENGTH, 0.07, SEGMENTS, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    // A gentle wave along each streak.
    const { position } = mesh.geometry.attributes;
    for (let k = 0; k < position.count; k++) {
      const t = position.getX(k) / LENGTH + 0.5;
      position.setY(k, position.getY(k) + Math.sin(t * Math.PI * 2 + i) * 0.22);
      position.setZ(k, position.getZ(k) * Math.sin(t * Math.PI));
    }
    mesh.rotation.y = -Math.atan2(WIND_DIRECTION.y, WIND_DIRECTION.x);
    group.add(mesh);
    return { mesh, life: i / STREAKS, x: 0, y: 0, z: 0, placed: false };
  });
  let strength = 0;

  function place(streak, world) {
    const { x, y, radius } = landBounds(world);
    const reach = radius * 0.75;
    streak.x = x - world.size / 2 + (Math.random() * 2 - 1) * reach;
    streak.z = y - world.size / 2 + (Math.random() * 2 - 1) * reach;
    streak.y = 5 + Math.random() * 3.5;
    streak.placed = true;
  }

  function update(world, dt, still) {
    const target = still ? 0 : windOf(world.weather);
    strength += (target - strength) * Math.min(1, dt * 0.8);
    windUniforms.windStrength.value = strength;
    windUniforms.windPhase.value += dt * (1.1 + strength * 2.2);
    const speed = 3 + strength * 11;
    // A light breeze shows a few faint streaks, a storm shows them all.
    const count = Math.round(STREAKS * strength);
    streaks.forEach((streak, i) => {
      const { mesh } = streak;
      streak.life += dt * (0.25 + strength * 0.45);
      if (streak.life >= 1 || !streak.placed) {
        streak.life %= 1;
        place(streak, world);
      }
      const travel = (streak.life - 0.5) * speed * 2;
      mesh.position.set(streak.x + WIND_DIRECTION.x * travel, streak.y, streak.z + WIND_DIRECTION.y * travel);
      mesh.visible = i < count;
      mesh.material.opacity = Math.sin(streak.life * Math.PI) * (0.2 + strength * 0.35);
    });
  }

  // Starts at full strength in a newly opened world instead of building up.
  function reset(world, still) {
    strength = still ? 0 : windOf(world.weather);
    for (const streak of streaks) streak.placed = false;
    update(world, 0, still);
  }

  return { group, update, reset, get strength() { return strength; } };
}
