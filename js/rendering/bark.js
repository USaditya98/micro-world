// Bark, worked out dot by dot from where it is on the trunk: long furrows between plates,
// with moss on the damp side near the ground. In: position and core, as in tree-shapes.js.
export const BARK_NOISE = `
  float barkHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float barkNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(barkHash(i), barkHash(i + vec2(1, 0)), f.x), mix(barkHash(i + vec2(0, 1)), barkHash(i + vec2(1, 1)), f.x), f.y);
  }
  // From 0 in the furrows to 1 on the plates. at: around and along, in squares.
  float barkAt(vec2 at) {
    at.x += 0.05 * barkNoise(at * vec2(6.0, 2.5));
    float broad = abs(barkNoise(at * vec2(17.0, 2.6)) - 0.5) * 2.0, fine = barkNoise(at * vec2(52.0, 11.0));
    float cracks = smoothstep(0.03, 0.14, abs(barkNoise(at * vec2(9.0, 7.0) + 5.0) - 0.5));
    return smoothstep(0.02, 0.5, broad) * (0.72 + 0.28 * fine) * (0.75 + 0.25 * cracks);
  }`;
export function furrow(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vBark;\nvarying vec3 vRound;')
    // In the code of moveTree.
    .replace('float loose = part.y;', 'vBark = vec4(position - core, position.y);\n        vRound = normal;\n        float loose = part.y;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec4 vBark;\nvarying vec3 vRound;${BARK_NOISE}\nfloat plates = 1.0;\nfloat barkNear = 0.0;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      barkNear = 1.0 - smoothstep(9.0, 26.0, length(vViewPosition));
      float girth = max(0.03, length(vBark.xz));
      vec2 onBark = vec2(atan(vBark.z, vBark.x) * min(girth, 0.34), vBark.w);
      plates = mix(0.75, barkAt(onBark), barkNear);
      // White bark has bands and no furrows.
      float pale = smoothstep(0.55, 0.75, min(diffuseColor.r, diffuseColor.b));
      plates = mix(plates, 0.85 + 0.15 * barkNoise(onBark * vec2(4.0, 30.0)), pale);
      diffuseColor.rgb *= mix(vec3(0.42, 0.37, 0.33), vec3(1.16, 1.13, 1.08), plates);
      float mossy = smoothstep(0.45, 0.75, barkNoise(onBark * 3.0 + 3.0) * 0.6 + 0.5 - vBark.w * 0.28 + 0.12 * vRound.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.22, 0.06) * (0.6 + 0.7 * plates), mossy * 0.55 * smoothstep(-0.5, -0.3, vBark.w));
      // Earth that rain has splashed on its foot.
      diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(-0.1, 0.16 + 0.1 * barkNoise(onBark * 9.0), vBark.w);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (barkNear > 0.01) {
        vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
        float dx = dFdx(plates), dy = dFdy(plates);
        vec3 r1 = cross(down, normal), r2 = cross(normal, across);
        float size = dot(across, r1);
        vec3 slope = sign(size) * (dx * r1 + dy * r2) * 0.022 * barkNear;
        normal = normalize(abs(size) * normal - slope);
      }`);
}
