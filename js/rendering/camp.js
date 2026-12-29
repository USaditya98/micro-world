import * as THREE from 'three';
import { gather, sheet, timbered } from './canoe.js';
import { SOFT_NOISE } from './close-up.js';
import { clothes } from './person.js';
import { things } from './rests.js';
import { joined, place, turned, wood, woody } from './undergrowth.js';

// The fire and the tent of the forest walk. They stand on the ground of the world, and are no part of it.
const HIGH = 1.16, WIDE = 0.8, LONG = 1.02;
const CANVAS = '#bda676', HEM = '#8a7146', FLOOR = '#4d5140', BLANKET = '#7d3f2c', PILLOW = '#c9bb95', ROPE = '#cbbd97', POLE = '#8c6239', PEG = '#6b4a2b';

// Split wood that leans together over the embers, burnt black at the middle.
function pile() {
  const sticks = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + 0.3 * Math.sin(i * 3), lean = 0.62 + 0.13 * Math.sin(i * 5.3), long = 0.33 + 0.05 * Math.sin(i * 2.1);
    const stick = wood([[0, 0, 0, 0.026 + 0.006 * Math.sin(i * 1.7)], [long * 0.5, 0.006, 0, 0.028], [long, 0, 0.004, 0.019]], 9);
    for (let k = 0; k < stick.color.length; k += 3) { const black = Math.min(1, Math.max(0.16, 1.25 - stick.position[k] / long * 1.25)); for (let j = 0; j < 3; j++) stick.color[k + j] *= black; }
    // From its foot at the edge up to where the sticks meet.
    return turned(stick, new THREE.Matrix4().makeRotationY(-a).multiply(place(0.245, 0.02, 0, 0, 0, Math.PI - lean)));
  });
  return joined(sticks);
}

// Flames, sparks and glowing embers in one draw. Every tongue faces the camera and licks upwards.
function flames() {
  const list = [];
  const add = (kind, seed, x, z, size) => list.push([kind, seed, x, z, size]);
  add(2, 0.3, 0, 0, 0.27);
  [[0, 0, 1], [0.07, 0.04, 0.72], [-0.07, 0.03, 0.66], [0.01, -0.08, 0.6]].forEach(([x, z, size], i) => add(0, i * 0.37 + 0.1, x, z, size));
  for (let i = 0; i < 14; i++) add(1, (i * 0.618) % 1, Math.sin(i * 2.4) * 0.08, Math.cos(i * 2.4) * 0.08, 0.008 + 0.004 * (i % 3));
  const square = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(square.index);
  geometry.setAttribute('position', square.getAttribute('position'));
  geometry.setAttribute('what', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([kind, seed, , , size]) => [kind, seed, size])), 3));
  geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([, , x, z]) => [x, z])), 2));
  geometry.instanceCount = list.length;
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, much: { value: 0 }, blows: { value: new THREE.Vector2() } },
    vertexShader: `
      attribute vec3 what; attribute vec2 spot;
      uniform float time; uniform float much; uniform vec2 blows;
      varying vec2 vAt; varying vec2 vWhat; varying float vLeft;
      void main() {
        vAt = position.xy + 0.5; vWhat = what.xy; vLeft = 1.0;
        vec3 middle = (modelMatrix * vec4(spot.x, 0.0, spot.y, 1.0)).xyz;
        vec3 way = cameraPosition - middle;
        vec3 side = normalize(vec3(way.z, 0.0, -way.x));
        vec3 at;
        if (what.x > 1.5) at = middle + vec3(position.x, 0.0, -position.y) * what.z * 2.0 + vec3(0.0, 0.035, 0.0);
        else if (what.x > 0.5) {
          // Sparks climb, sway and go out.
          float age = fract(time * (0.32 + 0.2 * what.y) + what.y * 7.0), high = 0.25 + age * (1.0 + what.y);
          vec3 up = normalize(cross(way, side));
          vec3 to = middle + vec3(sin(age * 9.0 + what.y * 40.0) * 0.09 * age, high, cos(age * 8.0 + what.y * 23.0) * 0.09 * age) + vec3(blows.x, 0.0, blows.y) * age * age * 1.2;
          vLeft = (1.0 - age) * step(0.45, fract(what.y * 13.0 + floor(time * (0.32 + 0.2 * what.y) + what.y * 7.0) * 0.37));
          at = to + (side * position.x + up * position.y) * what.z;
        } else {
          float up = position.y + 0.5;
          at = middle + side * position.x * 0.62 * what.z + vec3(0.0, 0.03 + up * 1.02 * what.z * (0.35 + 0.65 * much), 0.0) + vec3(blows.x, 0.0, blows.y) * up * up * 0.5;
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform float time; uniform float much;
      varying vec2 vAt; varying vec2 vWhat; varying float vLeft;
      ${SOFT_NOISE}
      void main() {
        vec3 color; float solid;
        if (vWhat.x > 1.5) {
          float far = length(vAt - 0.5) * 2.0, coals = soft(vec3(vAt * 13.0, time * 0.35)), lumps = soft(vec3(vAt * 24.0, 3.0));
          float hot = (1.0 - smoothstep(0.35, 0.95, far + (lumps - 0.5) * 0.4)) * (0.35 + 0.65 * much);
          color = mix(vec3(0.75, 0.09, 0.01), vec3(1.6, 0.62, 0.14), smoothstep(0.35, 0.75, coals)) * (0.35 + 0.9 * smoothstep(0.3, 0.7, lumps));
          solid = hot * smoothstep(0.01, 0.2, much);
        } else if (vWhat.x > 0.5) {
          color = vec3(2.4, 1.1, 0.3);
          solid = (1.0 - smoothstep(0.2, 0.5, length(vAt - 0.5))) * vLeft * much;
        } else {
          float x = (vAt.x - 0.5) * 2.0, y = vAt.y, own = vWhat.y * 31.0;
          float slow = soft(vec3(x * 1.7 + own, y * 1.9 - time * 1.7, time * 0.5)), fast = soft(vec3(x * 4.6 - own, y * 4.4 - time * 3.6, time * 0.9));
          // The higher, the more the air tears it about, and the thinner it gets.
          float fine = soft(vec3(x * 9.0 + own, y * 7.5 - time * 5.2, time * 1.3));
          float bent = x + (slow - 0.5) * 1.5 * y + (fast - 0.5) * 0.85 * y + (fine - 0.5) * 0.3 * y;
          float wide = mix(0.62, 0.07, pow(y, 0.62)) * smoothstep(-0.12, 0.16, y);
          float inside = 1.0 - abs(bent) / max(0.02, wide);
          float ends = 1.0 - smoothstep(0.3, 0.86, y + (fast - 0.45) * 0.95 + (slow - 0.5) * 0.4 + (fine - 0.5) * 0.25);
          // Darker folds run up through it.
          inside -= smoothstep(0.52, 0.8, fast) * 0.55 * smoothstep(0.1, 0.5, y);
          float heat = clamp(inside, 0.0, 1.0) * ends;
          solid = smoothstep(0.02, 0.5, heat) * smoothstep(0.02, 0.35, much) * 0.74;
          color = mix(vec3(0.62, 0.07, 0.005), vec3(1.05, 0.3, 0.02), smoothstep(0.08, 0.42, heat));
          color = mix(color, vec3(1.15, 0.66, 0.16), smoothstep(0.4, 0.85, heat));
          // Bluish and thin right above the wood.
          solid *= mix(0.4, 0.92, smoothstep(0.0, 0.2, y));
        }
        if (solid < 0.004) discard;
        // Light that is added, and only covers a little of what is behind it.
        gl_FragColor = vec4(color * solid, solid * 0.55);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

// The canvas of a ridge tent hangs a little between its poles. The door is at -Z.
function tentParts() {
  const span = (v) => v * 2 - 1, w = (y) => WIDE * (1 - y / HIGH), ridge = (u) => HIGH - 0.035 * Math.sin(Math.PI * u);
  const slope = (s) => sheet(14, 14, (u, v) => {
    const hang = Math.sin(Math.PI * v) * (0.035 + 0.02 * Math.sin(Math.PI * u)) + 0.006 * Math.sin(u * 21) * v, y = ridge(u) * (1 - v);
    return [s * (WIDE * v - hang * 0.8), Math.max(0.004, y - hang * 0.5), span(u) * LONG * (1 + 0.03 * v)];
  }, s < 0);
  const gable = (from, to, z, wave, s) => sheet(12, 12, (u, v) => {
    const y = v * HIGH * 0.995, across = from + (to - from) * u;
    return [s * across * w(y), Math.max(0.004, y), z + wave(u, v)];
  }, s > 0);
  const tent = [
    ...[-1, 1].map((s) => [slope(s), CANVAS, 1]),
    // Hems along the ridge and the ground.
    [new THREE.BoxGeometry(0.05, 0.012, LONG * 2.02).translate(0, HIGH - 0.004, 0), HEM, 1],
    ...[-1, 1].map((s) => [new THREE.BoxGeometry(0.035, 0.014, LONG * 2.05).translate(s * WIDE * 0.985, 0.012, 0), HEM, 1]),
    ...[-1, 1].map((s) => [gable(0, 1, LONG * 0.985, (u, v) => 0.03 * Math.sin(Math.PI * u) * (1 - v), s), CANVAS, 1]),
  ];
  // The door, tied back on both sides like a curtain, or hanging down.
  const open = [-1, 1].map((s) => [gable(0.7, 1, -LONG, (u, v) => (-0.035 * Math.sin(u * 17) - 0.03) * (1 - v) * (0.35 + 0.65 * Math.abs(v - 0.45)), s), CANVAS, 1]);
  const shut = [-1, 1].map((s) => [gable(-0.02, 1, -LONG, (u, v) => (-0.018 * Math.sin(u * 13 + s) - 0.02 * (1 - u)) * (1 - v), s), CANVAS, 1]);
  const inside = [
    [new THREE.BoxGeometry(WIDE * 1.92, 0.012, LONG * 1.96).translate(0, 0.022, 0), FLOOR, 1],
    [sheet(12, 20, (u, v) => { const x = span(u), z = span(v), edge = (1 - x ** 6) * (1 - z ** 10); return [-0.3 + x * 0.23, 0.03 + 0.085 * edge + 0.012 * Math.sin(v * 19 + u * 3) * edge, 0.1 + z * 0.66]; }, true), BLANKET, 1],
    [sheet(10, 8, (u, v) => { const x = span(u), z = span(v), edge = Math.sqrt(Math.max(0, (1 - x ** 4) * (1 - z ** 4))); return [-0.3 + x * 0.19, 0.03 + 0.12 * edge, 0.72 + z * 0.12]; }, true), PILLOW, 1],
  ];
  const rope = (from, to, r = 0.0045) => { const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a); return new THREE.CylinderGeometry(r, r, way.length(), 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray()); };
  const pegs = [[0, -LONG - 0.75], [0, LONG + 0.75], ...[-1, 1].flatMap((s) => [-0.62, 0.62].map((z) => [s * (WIDE + 0.36), z]))];
  const poles = [
    ...[-1, 1].map((s) => [new THREE.CylinderGeometry(0.016, 0.018, HIGH + 0.07, 9).translate(0, (HIGH + 0.07) / 2, s * (LONG + 0.012)), POLE]),
    ...pegs.map(([x, z]) => [rope([x, -0.04, z], [x * 1.03, 0.075, z * 1.03], 0.011), PEG]),
    [rope([0, HIGH + 0.02, -LONG], [0, 0.05, -LONG - 0.75]), ROPE], [rope([0, HIGH + 0.02, LONG], [0, 0.05, LONG + 0.75]), ROPE],
    ...[-1, 1].flatMap((s) => [-0.62, 0.62].map((z) => [rope([s * WIDE * 0.55, HIGH * 0.45, z], [s * (WIDE + 0.36), 0.05, z]), ROPE])),
  ];
  return { cloth: (list) => gather(list, 'stuff'), tent, open, shut, inside, poles };
}
// The cloth of clothes wants to know what shines, too.
const dull = (geometry) => geometry.setAttribute('shine', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1));

const ease = (from, to, dt, speed) => from + (to - from) * (1 - Math.exp(-dt * speed));

export function createCamp() {
  const group = new THREE.Group(), hearth = new THREE.Group(), tent = new THREE.Group(), seat = new THREE.Group();
  group.add(hearth, tent, seat);
  let fire = null, ringed = null, canvas = null, doors = null, much = 0, glow = 0, burnt = null;

  // Made when a walk begins, so that nothing has to wait for it on the way.
  function prepare() {
    if (fire) return;
    const add = (to, geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
    const [[bench, bark], [stones, stone]] = things();
    add(hearth, pile(), woody());
    ringed = add(hearth, stones, stone);
    // The stones of a bench lie in front of it.
    ringed.position.z = -1.45;
    fire = flames();
    hearth.add(fire);
    add(seat, bench, bark);
    const { cloth, tent: walls, open, shut, inside, poles } = tentParts();
    canvas = clothes();
    canvas.side = THREE.DoubleSide;
    add(tent, dull(cloth(walls)), canvas);
    doors = [add(tent, dull(cloth(open)), canvas), add(tent, dull(cloth(shut)), canvas)];
    add(tent, dull(cloth(inside)), canvas);
    add(tent, gather(poles), timbered([60, 6, 60]));
  }
  // Everything is in the picture while the shaders are made ready.
  function begin() {
    prepare();
    much = glow = 0;
    burnt = null;
    hearth.visible = tent.visible = seat.visible = true;
  }

  // lie: how the ground slopes there, ahead and to the right.
  const stand = (node, { x, y, h, yaw, lie = null }, half) => { node.position.set(x - half, h, y - half); node.rotation.set(lie ? -Math.atan(lie.ahead) : 0, Math.PI - yaw, lie ? -Math.atan(lie.right) : 0, 'YXZ'); };
  // camp: { fire: { x, y, h, yaw, ring, lit, log }, tent: { x, y, h, yaw, shut } }, either of them null.
  function update(dt, time, { half, camp, night, wind, still }) {
    const { fire: burns, tent: stands } = camp;
    hearth.visible = Boolean(burns);
    seat.visible = Boolean(burns?.log);
    tent.visible = Boolean(stands);
    if (burns !== burnt) { burnt = burns; much = 0; }
    much = burns ? ease(much, burns.lit ? 1 : 0, dt, burns.lit ? 0.8 : 1.6) : 0;
    if (burns) {
      stand(hearth, burns, half);
      ringed.visible = !burns.ring;
      if (burns.log) stand(seat, burns.log, half);
      fire.visible = much > 0.01;
      fire.material.uniforms.much.value = much;
      if (!still) fire.material.uniforms.time.value = time;
      fire.material.uniforms.blows.value.set(wind.x, wind.z);
    }
    if (stands) {
      stand(tent, stands, half);
      doors[0].visible = !stands.shut;
      doors[1].visible = Boolean(stands.shut);
    }
    // A lantern inside makes the canvas glow.
    glow = ease(glow, stands?.shut ? 0.15 + 0.85 * night : 0, dt, 1.5);
    canvas.emissive.set('#d98a3c').multiplyScalar(0.34 * glow * (1 + 0.04 * Math.sin(time * 9.3)));
    // Where the light of the fire comes from, for whoever has a lamp to put there.
    return much > 0.01 ? { x: burns.x - half, y: burns.h + 0.42, z: burns.y - half, much } : null;
  }
  return { group, begin, update, get much() { return much; } };
}
