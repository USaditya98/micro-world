import * as THREE from 'three';
import { SOFT_NOISE } from './close-up.js';
import { STUFF } from './houses.js';
import { inWeather } from './wet.js';

// What the buildings of a village are made of, worked out dot by dot: wood, stone, straw, plaster and
// cloth. One material draws all of them. Each building tells it how far it is built, how much light
// there is inside, how high its crops stand, and the colour of its cloth or how ripe the wheat is.
export const villageUniforms = { snowed: { value: 0 }, evening: { value: 0 }, breeze: { value: 0 }, moment: { value: 0 } };
const f = (n) => n.toFixed(1);

const HEAD = `
  attribute vec2 made;
  attribute vec3 along;
  attribute vec4 state;
  uniform float breeze, moment;
  varying vec2 vMade;
  varying vec3 vSpotAt, vAlongIt, vFaces;
  varying vec4 vState;`;
// Parts that are not there yet shrink to nothing.
const MOVE = `
  vMade = made; vSpotAt = position; vAlongIt = along; vFaces = normal; vState = state;
  if (state.x < 1.0 && state.x * 5.0 < made.y + 0.15) transformed = vec3(0.0);
  if (abs(made.x - ${f(STUFF.crop)}) < 0.5) {
    if (state.z < 0.04) transformed = vec3(0.0);
    else transformed.y = 0.1 + (transformed.y - 0.1) * (0.2 + 0.8 * state.z);
  }
  if (made.x > ${f(STUFF.wheat - 0.5)}) {
    if (state.z < 0.03 || state.x < 1.0) transformed = vec3(0.0);
    else {
      float tall = transformed.y;
      transformed.y *= 0.12 + 0.88 * state.z;
      transformed.xz += vec2(0.8, 0.45) * tall * tall * breeze * (0.12 + 0.14 * sin(moment * 1.7 + position.x * 1.4 + position.z * 0.9));
    }
  }`;

export function masonry() {
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), air = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    air(shader);
    Object.assign(shader.uniforms, villageUniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>${MOVE}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vMade;
        varying vec3 vSpotAt, vAlongIt, vFaces;
        varying vec4 vState;
        uniform float snowed, evening;
        float dents = 0.0, glowing = 0.0;
        ${SOFT_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float stuff = floor(vMade.x + 0.5), dot_ = max(length(dFdx(vSpotAt)), length(dFdy(vSpotAt)));
          vec3 way = normalize(vAlongIt), out_ = normalize(vFaces), over = cross(way, out_);
          float lengthwise = dot(vSpotAt, way), across = dot(vSpotAt, over) + dot(vSpotAt, out_) * 0.7;
          if (stuff == ${f(STUFF.timber)} || stuff == ${f(STUFF.shingle)}) {
            float grained = soft(vec3(lengthwise * 5.0, across * 62.0, 3.0)), broad = soft(vec3(lengthwise * 1.7, across * 13.0, 9.0));
            float clear = 1.0 - smoothstep(0.012, 0.045, dot_);
            diffuseColor.rgb *= mix(1.0, 0.72 + 0.5 * grained, clear * 0.8) * (0.78 + 0.4 * broad);
            dents = grained * clear * 0.5;
          } else if (stuff == ${f(STUFF.thatch)}) {
            float straws = soft(vec3(lengthwise * 3.0, across * 85.0, 1.0)), tufts = soft(vec3(lengthwise * 4.0, across * 17.0, 5.0));
            float clear = 1.0 - smoothstep(0.01, 0.04, dot_);
            diffuseColor.rgb *= mix(1.0, 0.6 + 0.75 * straws, clear * 0.85) * (0.66 + 0.6 * tufts);
            dents = straws * clear * 0.7 + tufts * 0.5;
          } else if (stuff == ${f(STUFF.stone)}) {
            float side = abs(out_.x) > abs(out_.z) ? vSpotAt.z : vSpotAt.x, up_ = abs(out_.y) > 0.7 ? vSpotAt.z : vSpotAt.y;
            float row = up_ / 0.17 + 0.25 * soft(vSpotAt * 4.0), layer = floor(row), wide = 0.3 + 0.1 * grain(vec3(layer, 2.0, 1.0));
            float at = side / wide + 0.5 * mod(layer, 2.0) + 0.2 * grain(vec3(layer, 5.0, 3.0)) + 0.18 * soft(vSpotAt * 5.0), block = floor(at);
            vec2 edge = min(fract(vec2(at, row)), 1.0 - fract(vec2(at, row))) * vec2(wide, 0.17);
            float joint = 1.0 - smoothstep(0.004, 0.02 + dot_, min(edge.x, edge.y)), clear = 1.0 - smoothstep(0.03, 0.09, dot_);
            float tone = grain(vec3(block, layer, 1.0)), rough_ = soft(vSpotAt * 21.0);
            diffuseColor.rgb *= (0.78 + 0.36 * mix(0.5, tone, clear)) * (0.82 + 0.34 * rough_) * (1.0 - 0.42 * joint * clear);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.02, 0.86), step(0.6, tone) * clear);
            dents = (rough_ * 0.5 - joint * 1.2) * clear;
          } else if (stuff == ${f(STUFF.plaster)}) {
            float stains = soft(vSpotAt * 3.1), fine = soft(vSpotAt * 24.0);
            diffuseColor.rgb *= 0.86 + 0.16 * stains + 0.06 * fine;
            diffuseColor.rgb *= mix(vec3(0.8, 0.74, 0.64), vec3(1.0), smoothstep(0.15, 0.6, vSpotAt.y + 0.2 * stains));
            dents = fine * 0.3;
          } else if (stuff == ${f(STUFF.soil)}) {
            float clods = soft(vSpotAt * 15.0);
            diffuseColor.rgb *= 0.66 + 0.6 * clods;
            dents = clods;
          } else if (stuff == ${f(STUFF.dyed)}) {
            diffuseColor.rgb *= vState.w < 0.5 ? vec3(0.62, 0.07, 0.05) : vState.w < 1.5 ? vec3(0.07, 0.2, 0.5) : vState.w < 2.5 ? vec3(0.8, 0.42, 0.05) : vec3(0.13, 0.36, 0.14);
          } else if (stuff == ${f(STUFF.wheat)}) {
            vec3 young = vec3(0.13, 0.3, 0.06), ripe = vec3(0.8, 0.52, 0.13);
            diffuseColor.rgb *= mix(young, ripe, smoothstep(0.45, 1.0, vState.z)) * (0.45 + 0.75 * smoothstep(0.0, 0.7, vSpotAt.y));
          } else if (stuff == ${f(STUFF.glass)}) {
            glowing = vState.y * evening * (0.75 + 0.25 * soft(vSpotAt * 4.0));
          }
          // Snow lies on roofs and other things that look up.
          float white = snowed * smoothstep(0.3, 0.62, out_.y) * step(vMade.x, ${f(STUFF.soil + 0.5)});
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), white * (0.86 + 0.14 * soft(vSpotAt * 6.0)));
          dents *= 1.0 - white;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nif (floor(vMade.x + 0.5) == ${f(STUFF.glass)}) roughnessFactor = 0.18;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowing * vec3(1.5, 0.78, 0.26);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), r1 = cross(b, normal), r2 = cross(normal, a);
          float size = dot(a, r1);
          normal = normalize(abs(size) * normal - sign(size) * (dFdx(dents) * r1 + dFdy(dents) * r2) * 0.016);
        }`);
  };
  material.customProgramCacheKey = () => 'masonry';
  return material;
}
// Shadows need the same parts to be missing, and the same crops to be low.
export function masonryShade() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, villageUniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${HEAD}`).replace('#include <begin_vertex>', `vec3 transformed = position; vec3 normal = vec3(0.0, 1.0, 0.0);${MOVE}`);
  };
  material.customProgramCacheKey = () => 'masonry-shade';
  return material;
}
