import { BARK_NOISE } from './bark.js';
import { wetStone } from './wet.js';

// Stone seen from close by: grain, stains, fine cracks, and moss where rain stays longest.
// cracks: how deep those are, from 0 to 1.
export function stony(material, scale = 1, cracks = 1) {
  wetStone(material);
  const wet = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    wet(shader);
    shader.uniforms.finely = { value: scale };
    shader.uniforms.cracked = { value: cracks };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTop;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vTop = normal;
      #ifdef USE_INSTANCING
        vTop = normalize(mat3(instanceMatrix) * normal);
      #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTop;${BARK_NOISE}\nuniform float finely, cracked;\nfloat rough_ = 0.5;
        float sided(vec3 p, vec3 n) { vec3 w = abs(n); w /= w.x + w.y + w.z; const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8); return barkNoise(turn * p.zy) * w.x + barkNoise(turn * p.xz) * w.y + barkNoise(turn * p.xy) * w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 spotOn = vWet * finely;
        float dot_ = max(length(dFdx(spotOn)), length(dFdy(spotOn)));
        float broad = sided(spotOn * 1.6, vTop), grain = mix(0.5, sided(spotOn * 22.0, vTop), 1.0 - smoothstep(0.25, 0.7, dot_ * 22.0)), seams = mix(1.0, smoothstep(0.0, 0.055, abs(sided(spotOn * 2.7 + 7.0, vTop) - 0.5)), cracked);
        rough_ = broad * 0.7 + grain * 0.22 + seams * 0.35;
        diffuseColor.rgb *= (0.62 + 0.5 * broad) * (0.8 + 0.4 * grain) * (0.62 + 0.38 * seams);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.0, 0.82), smoothstep(0.5, 0.8, sided(spotOn * 0.9 + 3.0, vTop)));
        float mossy = smoothstep(0.62, 0.86, vTop.y * 0.55 + sided(spotOn * 2.2 + 11.0, vTop) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.22, 0.055) * (0.6 + 0.8 * grain), mossy * 0.7);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition), r1 = cross(down, normal), r2 = cross(normal, across);
        float size = dot(across, r1);
        normal = normalize(abs(size) * normal - sign(size) * (dFdx(rough_) * r1 + dFdy(rough_) * r2) * 0.05 / finely);`);
  };
  material.customProgramCacheKey = () => 'stony';
  return material;
}
