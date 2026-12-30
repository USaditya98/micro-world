import { WET_GROUND, wetUniforms } from './wet.js';

// Values shared by everything that is in, under or beside water.
export const waterUniforms = {
  waterTime: { value: 0 },
  // Height of the surface, which moves with rain and drought.
  waterHeight: { value: 0 },
  // Soil washed into the water, from 0 to 1, and how much higher or lower than usual rivers run.
  mud: { value: 0 },
  rise: { value: 0 },
  // How strongly sunlight dances over the lake bed, from 0 to 1.
  caustics: { value: 0 },
};

// Darkens wet ground along the shore, and plays rippling light on the lake bed.
export function lightUnderwater(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, waterUniforms, wetUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSpot;
        uniform float waterTime;
        uniform float waterHeight;
        uniform float caustics;
        ${WET_GROUND.head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 facing = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
        float puddleSky = 0.0;
        // Leaves out the cut sides of the land.
        if (abs(facing.y) > 0.3) {
          float under = waterHeight - vSpot.y;
          if (under > 0.0) {
            vec2 p = vSpot.xz * 3.4;
            float a = sin(p.x + waterTime * 0.9 + 1.4 * sin(p.y * 0.8 - waterTime * 0.5));
            float b = sin(p.y - waterTime * 0.7 + 1.4 * sin(p.x * 0.9 + waterTime * 0.6));
            float web = pow(1.0 - abs(a + b) * 0.5, 7.0);
            // Water takes the red out of the light first, and most of it further down.
            diffuseColor.rgb *= exp(-under * vec3(1.15, 0.6, 0.5));
            diffuseColor.rgb += vec3(0.75, 0.9, 0.75) * web * caustics * 0.42 * smoothstep(0.02, 0.16, under) * exp(-under * 1.3);
          } else diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 0.1, -under));
        }
        ${WET_GROUND.color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${WET_GROUND.rough}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${WET_GROUND.glow}`)
      .replace('#include <opaque_fragment>', `${WET_GROUND.air}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'ground';
  return material;
}
