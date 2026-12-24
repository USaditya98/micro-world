import * as THREE from 'three';
import { ball, bone, canine, cone, deer, duck, glance, goat, mix, owl, rabbit, squirrel, stepLegs, TURN } from './models.js';

// The animals of the real world biomes. Most are the forest's models with their own
// colours and proportions; hoppers, giants and running birds have bodies of their own.

const both = (make) => [-1, 1].flatMap(make);
const LEGS = [[-1, 1], [1, 1], [-1, -1], [1, -1]];

// Kangaroos and their kin: up on long hind legs, with a tail to balance on.
function hopper({ COAT, PALE, DARK = '#2b211c', size, markerAt, ears = 1, feet = 1, tuft = null, face = 1 }) {
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.5, 0, [
    [ball(0.25, 0.9, 1.1, 1), COAT, 0, 0, -0.06],
    [ball(0.18, 0.85, 1.35, 0.85), COAT, 0, 0.27, 0.06],
    [ball(0.15, 0.8, 1.5, 0.6), PALE, 0, 0.12, 0.15],
    ...both((s) => [
      [new THREE.CylinderGeometry(0.035, 0.022, 0.24, 5).rotateX(-0.6), COAT, s * 0.13, 0.28, 0.21],
      [ball(0.03), DARK, s * 0.13, 0.19, 0.28],
    ]),
  ]);
  const head = bone(body, 0, 0.56, 0.1, [
    [ball(0.12, 0.85, 0.95, 1.1), COAT, 0, 0, 0.02],
    [ball(0.075, 0.85, 0.8, 1.3 * face), COAT, 0, -0.035, 0.13],
    [ball(0.028), DARK, 0, -0.025, 0.13 + 0.1 * face],
    ...both((s) => [
      [ball(0.02), DARK, s * 0.09, 0.025, 0.08],
      [ball(0.13 * ears, 0.38, 1, 0.22), COAT, s * 0.075, 0.1 + 0.09 * ears, -0.02],
    ]),
  ]);
  const legs = [-1, 1].map((s) => bone(body, s * 0.16, -0.08, -0.04, [
    [ball(0.16, 0.6, 1.15, 0.95), COAT, 0, -0.06, 0.02],
    [new THREE.CylinderGeometry(0.045, 0.03, 0.3, 5).rotateX(0.5), COAT, 0, -0.25, -0.05],
    [ball(0.05, 0.85, 0.6, 3.1 * feet), DARK, 0, -0.39, 0.07],
  ]));
  const tail = bone(body, 0, -0.1, -0.22, [
    [cone(0.075, 0.85, 6).rotateX(-Math.PI / 2 - 0.32), COAT, 0, -0.12, -0.38],
    ...(tuft ? [[ball(0.07, 0.8, 0.8, 1.6), tuft, 0, -0.25, -0.78]] : []),
  ]);
  return {
    root, size, markerAt, hop: 0.3, cadence: 0.75,
    pose({ walk, rest, down, gait, time }) {
      const hop = gait % 1, air = Math.sin(Math.PI * hop);
      const lean = mix(0.12, 0.7, Math.max(down, walk * 0.8));
      body.position.y = mix(0.5, 0.27, rest);
      body.rotation.x = mix(lean + Math.cos(Math.PI * hop) * 0.12 * walk, 1.05, rest);
      head.rotation.x = mix(-lean * 0.8 + down * (1 + Math.sin(time * 9) * 0.07), -0.75, rest);
      head.rotation.y = glance(time) * 0.8 * (1 - walk) * (1 - down) * (1 - rest);
      legs.forEach((leg) => { leg.rotation.x = -lean + mix(0, -0.75 + air * 1.35, walk) - 0.35 * rest; });
      tail.rotation.x = -lean * 0.7 + (air * 0.45 - 0.1) * walk;
    },
  };
}

// Large, heavy animals on four pillars. trunk, tusks, horns, hump, mane and a long neck
// make them an elephant, a giraffe, a bison, a camel or a tapir.
function beast({
  COAT, PALE = COAT, DARK = '#2e2822', size, markerAt, leg = 0.62, stout = 1, long = 1, neck = 0.3, up = 0.35, headSize = 1, muzzle = 1,
  trunk = 0, tusks = 0, ears = 0.1, hump = null, shoulder = 0, horns = null, HORN = '#d8cdb8', skirt = null, beard = null, patches = null, mane = null, tailTuft = DARK,
}) {
  const root = new THREE.Object3D();
  const girth = 0.33 * stout;
  const spots = patches ? Array.from({ length: 26 }, (_, i) => {
    const s = i % 2 ? 1 : -1, z = -0.42 + ((i * 7) % 13) * 0.065, high = -0.1 + ((i * 5) % 7) * 0.05;
    return [ball(0.066, 0.35, 1, 1), patches, s * girth * 0.86 * Math.sqrt(Math.max(0.1, 1 - (high / girth) ** 2 - ((z + 0.03) / (0.6 * long)) ** 2)), high, z];
  }) : [];
  const body = bone(root, 0, leg + girth * 0.75, 0, [
    [ball(girth, 0.88, 1, 1.6 * long), COAT, 0, 0, -0.04],
    [ball(girth * (0.86 + shoulder), 0.88, 1.08, 1), COAT, 0, 0.03 + shoulder * 0.14, 0.27 * long],
    ...(hump ? [[ball(0.17, 0.75, 1.15, 1.05), hump, 0, girth * 0.95, -0.04]] : []),
    ...(skirt ? both((s) => [-0.3, -0.1, 0.1, 0.3].map((z) => [ball(0.15, 0.4, 1.5, 0.85), skirt, s * girth * 0.72, -0.14, z * long])) : []),
    [new THREE.CylinderGeometry(0.018, 0.014, 0.4, 4).rotateX(0.18), COAT, 0, -0.08, -0.53 * long - 0.02],
    [ball(0.038, 0.8, 1.5, 0.8), tailTuft, 0, -0.28, -0.53 * long - 0.055],
    ...spots,
  ]);
  const r = 0.17 * headSize;
  const tip = [Math.cos(up) * neck, Math.sin(up) * neck]; // out, up
  const head = bone(body, 0, 0.1, 0.4 * long, [
    [new THREE.CylinderGeometry(0.1 * (neck > 0.6 ? 0.8 : 1.2) * stout, 0.2 * stout, neck + 0.12, 7).rotateX(Math.PI / 2 - up), COAT, 0, tip[1] * 0.5, tip[0] * 0.5],
    ...(patches ? both((s) => [0.2, 0.42, 0.62, 0.82].map((t) => [ball(0.05, 0.4, 1, 0.9), patches, s * 0.1 * (1.35 - t * 0.55), tip[1] * t, tip[0] * t])) : []),
    ...(mane ? [0.15, 0.4, 0.65, 0.9].map((t) => [ball(0.1, 0.5, 1, 1), mane, 0, tip[1] * t + 0.12, tip[0] * t - 0.06]) : []),
    [ball(r, 0.9, 1, 1.15), COAT, 0, tip[1], tip[0] + r * 0.6],
    [ball(r * 0.66, 0.9, 0.85, 1.35 * muzzle), PALE, 0, tip[1] - r * 0.35, tip[0] + r * (1.2 + 0.35 * muzzle)],
    ...(beard ? [[cone(0.08, 0.28, 5).rotateX(Math.PI), beard, 0, tip[1] - r * 1.6, tip[0] + r * 0.9]] : []),
    ...both((s) => [
      [ball(0.024), DARK, s * r * 0.82, tip[1] + r * 0.2, tip[0] + r * 1.05],
      [ball(ears, 0.9, ears > 0.15 ? 1.15 : 0.6, 0.22), COAT, s * (r * 0.8 + ears * 0.75), tip[1] + (ears > 0.15 ? -0.02 : r * 0.55), tip[0] + r * 0.05],
      ...(tusks ? [[new THREE.CylinderGeometry(0.012, 0.026, tusks, 5).rotateX(0.95), '#f3ecdc', s * r * 0.5, tip[1] - r * 0.95, tip[0] + r * 1.5]] : []),
      ...(horns === 'curved' ? [
        [new THREE.CylinderGeometry(0.03, 0.045, 0.16, 5).rotateZ(-s * 1.25), HORN, s * r * 1.15, tip[1] + r * 0.62, tip[0] + r * 0.4],
        [cone(0.03, 0.18, 5).rotateZ(-s * 0.2), HORN, s * (r * 1.15 + 0.08), tip[1] + r * 0.62 + 0.1, tip[0] + r * 0.4],
      ] : horns === 'drooping' ? [
        [new THREE.CylinderGeometry(0.035, 0.06, 0.2, 5).rotateZ(s * 0.35 + Math.PI), HORN, s * r * 0.95, tip[1] + r * 0.2, tip[0] + r * 0.6],
        [cone(0.03, 0.16, 5).rotateZ(-s * 0.9), HORN, s * (r * 0.95 + 0.1), tip[1] - r * 0.15, tip[0] + r * 0.7],
      ] : horns === 'knobs' ? [[new THREE.CylinderGeometry(0.018, 0.018, 0.12, 5), COAT, s * 0.05, tip[1] + r * 1.05, tip[0] + r * 0.35], [ball(0.028), DARK, s * 0.05, tip[1] + r * 1.05 + 0.07, tip[0] + r * 0.35]] : []),
    ]),
  ]);
  // Hangs from the face in three joints, and reaches down to feed.
  const joints = [];
  for (let i = 0, parent = head, at = [tip[1] - r * 0.5, tip[0] + r * 1.5]; trunk && i < 3; i++) {
    const wide = 0.075 - i * 0.017;
    parent = bone(parent, 0, at[0], at[1], [[new THREE.CylinderGeometry(wide, wide * 0.8, trunk / 3 + 0.03, 6), COAT, 0, -trunk / 6, 0]]);
    at = [-trunk / 3, 0];
    joints.push(parent);
  }
  const thick = 0.085 * stout;
  const legs = LEGS.map(([s, end]) => bone(body, s * girth * 0.52, -girth * 0.45, end * 0.31 * long, [
    [new THREE.CylinderGeometry(thick, thick * (stout > 1.1 ? 0.88 : 0.6), leg + girth * 0.3, 6), COAT, 0, -(leg + girth * 0.3) / 2, 0],
    [new THREE.CylinderGeometry(thick * (stout > 1.1 ? 0.92 : 0.65), thick * (stout > 1.1 ? 0.98 : 0.78), 0.06, 6), DARK, 0, -(leg + girth * 0.3) + 0.03, 0],
  ]));
  const stand = leg + girth * 0.75;
  return {
    root, size, markerAt, hop: 0.02, cadence: 0.62 / Math.max(0.6, leg),
    pose({ walk, run, rest, down, gait, time }) {
      const calm = (1 - walk) * (1 - down) * (1 - rest), beat = Math.sin(TURN * gait);
      body.position.y = mix(stand, girth * 0.85, rest);
      body.rotation.x = beat * 0.02 * walk + (trunk ? 0 : 0.1 * down * Math.min(1, neck));
      body.rotation.z = beat * 0.02 * walk;
      body.scale.y = 1 + Math.sin(time * 1.2) * 0.01 * (1 - walk);
      const reach = trunk ? 0.18 : up + 0.95 / Math.max(0.8, neck * 1.3);
      head.rotation.x = Math.sin(time * 0.7) * 0.03 + walk * Math.sin(TURN * 2 * gait) * 0.03 + down * (reach + Math.sin(time * 4) * 0.03);
      head.rotation.y = glance(time) * 0.45 * calm;
      joints.forEach((joint, i) => { joint.rotation.x = Math.sin(time * 1.1 - i * 0.8) * 0.12 * (1 - down) - 0.12 + down * [-0.15, 0.25, 0.9][i] * (0.75 + Math.sin(time * 1.6) * 0.25); });
      stepLegs(legs, { walk, run: run * 0.4, rest, gait }, 0.42, 1.5);
    },
  };
}

// A tall bird that cannot fly.
function emu() {
  const FEATHER = '#6d5a48', DARK = '#3b322b', SKIN = '#6f93a8', LEG = '#8a7a68';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.92, 0, [
    [ball(0.3, 0.82, 0.88, 1.35), FEATHER, 0, 0, -0.05],
    [ball(0.22, 0.95, 0.8, 1.2), DARK, 0, 0.08, -0.18],
    [ball(0.2, 0.8, 1.1, 0.8), FEATHER, 0, -0.08, -0.4],
  ]);
  const neck = bone(body, 0, 0.1, 0.28, [
    [new THREE.CylinderGeometry(0.05, 0.1, 0.62, 6).rotateX(0.22), DARK, 0, 0.27, 0.06],
    [new THREE.CylinderGeometry(0.048, 0.056, 0.2, 6).rotateX(0.22), SKIN, 0, 0.46, 0.1],
    [ball(0.085, 0.85, 0.9, 1.15), DARK, 0, 0.62, 0.15],
    [cone(0.04, 0.15).rotateX(Math.PI / 2), '#2b2622', 0, 0.6, 0.28],
    ...both((s) => [[ball(0.019), '#d9892f', s * 0.066, 0.64, 0.19]]),
  ]);
  const legs = [-1, 1].map((s) => bone(body, s * 0.12, -0.15, -0.04, [
    [ball(0.12, 0.8, 1.2, 0.95), FEATHER, 0, -0.06, 0],
    [new THREE.CylinderGeometry(0.03, 0.024, 0.66, 5), LEG, 0, -0.42, 0],
    [ball(0.05, 1, 0.45, 2), LEG, 0, -0.75, 0.06],
  ]));
  return {
    root, size: 0.95, markerAt: 1.95, hop: 0.05, cadence: 0.95,
    pose({ walk, run, rest, down, gait, time }) {
      const at = TURN * gait;
      body.position.y = mix(0.92, 0.32, rest);
      body.rotation.x = 0.2 * down + 0.1 * run;
      neck.rotation.x = mix(walk * (0.12 + Math.sin(at * 2) * 0.08), 2.05 + Math.sin(time * 6) * 0.08, down);
      neck.rotation.y = glance(time) * 0.9 * (1 - walk) * (1 - down);
      legs.forEach((leg, i) => {
        const swing = at + i * Math.PI;
        leg.rotation.x = mix(Math.sin(swing) * (0.6 + run * 0.35) * walk, -1.5, rest);
        leg.scale.y = 1 - 0.25 * walk * Math.max(0, -Math.cos(swing));
      });
    },
  };
}

const CAT = { ears: 'round', muzzle: 0.45, tail: 'rope', LEG: null };
const eagle = (more) => owl({ eagle: true, ...more });
const goose = (more) => duck({ long: 1.7, size: 0.86, ...more });

export const NATIVE_MODELS = {
  // Western Ghats
  ghats_hare: () => rabbit({ FUR: '#9c7a55', PALE: '#efe3cf', NAPE: '#2e2621', ear: 1.25, size: 0.6 }),
  sambar: () => deer({ COAT: '#6b4b36', PALE: '#8d6d52', HORN: '#b09a78', size: 1.12, markerAt: 2.2, mane: '#543a2a' }),
  nilgiri_tahr: () => goat({ COAT: '#6f5b45', SHADE: '#4c3e31', DARK: '#2c2620', HORN: '#3b342d', saddle: '#b3a184', horn: 1 }),
  giant_squirrel: () => squirrel({ FUR: '#7a2f22', PALE: '#ecc9a0', BACK: '#33201c', TIP: '#e9c79a', size: 0.78, markerAt: 0.95 }),
  spotbill: () => duck({ BODY: '#75675a', HEAD: '#b8a68c', BREAST: '#a2917b', BILL: '#2f2c2a', TIP: '#f0c03a', RING: '#8d7c67', WING: '#4e453d', FLASH: '#2f8f6b' }),
  dhole: () => canine({ COAT: '#b5532b', PALE: '#eed4b4', DARK: '#2b1f1b', LEG: '#a84c28', TAIL: '#2b1f1b', size: 0.86, markerAt: 1.15, longer: 1.1, brush: 0.9 }),
  hawk_eagle: () => eagle({ BROWN: '#7a5b40', WING: '#57402e', PALE: '#eadcc3', crest: 1 }),
  tiger: () => canine({ ...CAT, COAT: '#df7f2a', PALE: '#fbf1e0', DARK: '#251b17', stripes: '#251b17', size: 1.32, markerAt: 1.3, longer: 1.05, bulk: 1.12 }),
  asian_elephant: () => beast({ COAT: '#837d7b', DARK: '#5f5a58', size: 1.75, markerAt: 2.2, stout: 1.28, leg: 0.5, neck: 0.12, up: 0.5, headSize: 1.3, trunk: 0.72, tusks: 0.26, ears: 0.17, muzzle: 0.5 }),
  // African Savanna
  scrub_hare: () => rabbit({ FUR: '#a5937b', PALE: '#f4eddf', ear: 1.6, size: 0.6 }),
  zebra: () => deer({ COAT: '#f3efe6', PALE: '#f3efe6', DARK: '#26221f', horns: null, stripes: '#26221f', mane: '#26221f', TAIL: '#26221f', stout: 1.12, size: 1.05, markerAt: 2 }),
  klipspringer: () => goat({ COAT: '#a98a5e', SHADE: '#8b7250', DARK: '#2c2620', HORN: '#2c2723', horn: 0.35, beard: false, size: 0.72, markerAt: 1.3 }),
  vervet: () => squirrel({ FUR: '#9a9276', PALE: '#efeadb', FACE: '#26211e', tail: 'rope', ear: 0.5, size: 0.86, markerAt: 1 }),
  egyptian_goose: () => goose({ BODY: '#a98d6b', HEAD: '#cdb394', BREAST: '#bda07b', BILL: '#d98a8c', RING: '#7b4a32', EYE: '#7b4a32', WING: '#8c6a49', FLASH: '#f1ece2' }),
  jackal: () => canine({ COAT: '#c18a52', PALE: '#efe0c6', DARK: '#2e2825', LEG: '#c4915b', saddle: '#4a4643', TAIL: '#2e2825', ear: 1.3, size: 0.82, markerAt: 1.15, longer: 1.1, brush: 0.85 }),
  martial_eagle: () => eagle({ BROWN: '#4b3f38', WING: '#3a312c', PALE: '#f1ebe0', crest: 0.4, size: 0.72 }),
  lion: () => canine({ ...CAT, COAT: '#cf9d57', PALE: '#efdcb6', DARK: '#4a3021', mane: '#7c4a26', tuft: '#4a3021', size: 1.32, markerAt: 1.35, longer: 1.08, bulk: 1.1 }),
  african_elephant: () => beast({ COAT: '#8d847c', DARK: '#67605a', size: 1.95, markerAt: 2.45, stout: 1.28, leg: 0.55, neck: 0.12, up: 0.6, headSize: 1.2, trunk: 0.8, tusks: 0.38, ears: 0.27, muzzle: 0.5 }),
  giraffe: () => beast({ COAT: '#e6c485', PALE: '#efd9ae', DARK: '#4a3727', patches: '#a5622d', size: 1.45, markerAt: 3.5, stout: 0.86, leg: 1.12, long: 0.85, neck: 1.25, up: 1.12, headSize: 0.72, horns: 'knobs', shoulder: 0.1 }),
  // Amazon Rainforest
  agouti: () => rabbit({ FUR: '#8a4f2a', PALE: '#b5794a', PINK: '#a86f5a', ear: 0.32, size: 0.6 }),
  brocket: () => deer({ COAT: '#a34a26', PALE: '#d9a57c', DARK: '#2e1c16', HORN: '#8b735a', horns: 'spikes', size: 0.8, markerAt: 1.65 }),
  peccary: () => goat({ COAT: '#57504a', SHADE: '#6d655d', DARK: '#2a2623', horn: 0, beard: false, collar: '#d6ccb8', snout: true, size: 0.78, markerAt: 1.25 }),
  squirrel_monkey: () => squirrel({ FUR: '#b98c36', PALE: '#f6efe0', FACE: '#f6efe0', tail: 'rope', TIP: '#231e1b', ear: 0.5, size: 0.66 }),
  muscovy: () => duck({ BODY: '#25292a', HEAD: '#2c3130', BREAST: '#23282a', BILL: '#b04a3c', RING: '#2c3130', WING: '#2f4a40', FLASH: '#f4f1ea', PALE: '#25292a', size: 0.86 }),
  ocelot: () => canine({ ...CAT, COAT: '#d9a761', PALE: '#f7ecd6', DARK: '#2b2019', spots: '#2b2019', size: 0.82, markerAt: 1.05, longer: 0.95 }),
  harpy: () => eagle({ BROWN: '#8b9096', WING: '#3a3e44', PALE: '#f3f1ec', crest: 1.4, size: 0.76 }),
  jaguar: () => canine({ ...CAT, COAT: '#d99a42', PALE: '#f8ead0', DARK: '#271c16', spots: '#271c16', size: 1.24, markerAt: 1.25, longer: 0.95, bulk: 1.15 }),
  tapir: () => beast({ COAT: '#5e4d43', PALE: '#7b685b', DARK: '#2c2520', size: 1.2, markerAt: 1.45, stout: 1.08, leg: 0.4, neck: 0.24, up: 0.3, headSize: 0.9, muzzle: 1.7, ears: 0.07, mane: '#3c312b' }),
  // Himalayan Forest
  woolly_hare: () => rabbit({ FUR: '#b7a68c', PALE: '#f5f0e6', ear: 1.35, size: 0.62 }),
  musk_deer: () => deer({ COAT: '#6e5644', PALE: '#9c8369', DARK: '#2b211b', horns: null, tusks: true, size: 0.72, markerAt: 1.45 }),
  himalayan_tahr: () => goat({ COAT: '#7a4f31', SHADE: '#5c3a25', DARK: '#2a211b', HORN: '#3a332d', horn: 0.7, ruff: '#b98a59', beard: false }),
  red_panda: () => squirrel({ FUR: '#a8452a', PALE: '#f8efe2', FACE: '#f8efe2', BELLY: '#2b1d19', tail: 'ringed', ear: 0.85, EARS: '#f8efe2', size: 0.92, markerAt: 1.05 }),
  bar_headed_goose: () => goose({ BODY: '#b9bcba', HEAD: '#f4f1ea', BREAST: '#a8aba9', BILL: '#e6a23a', RING: '#33302f', NECK: '#55504d', CAP: '#24211f', WING: '#9a9e9d', FLASH: '#33302f' }),
  hill_fox: () => canine({ COAT: '#c0713a', PALE: '#f6e9d6', DARK: '#2f2521', LEG: '#2f2521', size: 0.84, markerAt: 1.15, longer: 1, brush: 1.2 }),
  himalayan_owl: () => owl({ BROWN: '#6d5746', WING: '#574437', PALE: '#d9c6a8', tufts: 0 }),
  snow_leopard: () => canine({ ...CAT, COAT: '#cfcbc0', PALE: '#f7f5ef', DARK: '#4a4744', spots: '#57534f', size: 1.12, markerAt: 1.2, longer: 0.95, bulk: 1.05, thick: 2 }),
  yak: () => beast({ COAT: '#3a2f29', PALE: '#7e746b', DARK: '#1f1a17', size: 1.42, markerAt: 1.8, stout: 1.2, leg: 0.44, neck: 0.26, up: 0.1, shoulder: 0.2, horns: 'curved', skirt: '#2c231f' }),
  // Temperate Forest
  brown_hare: () => rabbit({ FUR: '#a9814f', PALE: '#f4ead8', ear: 1.55, size: 0.64 }),
  roe_deer: () => deer({ COAT: '#b06a36', PALE: '#f0dfc4', horns: 'spikes', size: 0.82, markerAt: 1.7 }),
  chamois: () => goat({ COAT: '#8a6440', SHADE: '#5c422d', DARK: '#2a211b', HORN: '#26211e', horn: 0.45, beard: false, mask: '#f2e6cf' }),
  red_squirrel: () => squirrel({ FUR: '#b24d22', PALE: '#f8ecda', TIP: '#c8683a' }),
  mallard: () => duck(),
  red_fox: () => canine(),
  tawny_owl: () => owl({ BROWN: '#8a6040', WING: '#6d4a32', PALE: '#e6cfae', tufts: 0 }),
  grey_wolf: () => canine({ COAT: '#7f858c', PALE: '#d6d3cb', DARK: '#33353a', LEG: '#8d9196', size: 1.12, markerAt: 1.15, longer: 1.28, brush: 0.72 }),
  bison: () => beast({ COAT: '#5e3f2a', PALE: '#4a3222', DARK: '#241a14', size: 1.5, markerAt: 1.95, stout: 1.16, leg: 0.5, neck: 0.22, up: -0.05, headSize: 1.15, shoulder: 0.34, horns: 'curved', HORN: '#3a322c', beard: '#38261a' }),
  // Australian Woodland
  bettong: () => hopper({ COAT: '#a96f4a', PALE: '#e6cfb4', size: 0.62, markerAt: 0.95, ears: 0.75, feet: 0.85 }),
  kangaroo: () => hopper({ COAT: '#8f8478', PALE: '#d9d1c4', size: 1.28, markerAt: 1.95 }),
  rock_wallaby: () => hopper({ COAT: '#7a5a48', PALE: '#c49a78', size: 0.86, markerAt: 1.35, ears: 0.8, tuft: '#2f2522' }),
  koala: () => squirrel({ FUR: '#9a9da1', PALE: '#f0eeea', FACE: '#9a9da1', NOSE: '#26262a', tail: null, ear: 1.5, EARS: '#c9cbcd', size: 0.95, markerAt: 0.95 }),
  wood_duck: () => duck({ BODY: '#a3a19c', HEAD: '#5b3b2b', BREAST: '#8d8173', BILL: '#3a3936', RING: '#5b3b2b', WING: '#85837e', FLASH: '#2f5a48' }),
  quoll: () => canine({ ...CAT, COAT: '#7a4a30', PALE: '#d9b591', DARK: '#2b1e18', spots: '#f6efe2', NOSE: '#d79a92', muzzle: 0.7, size: 0.68, markerAt: 0.95, longer: 0.8, thick: 1.4 }),
  wedge_tail: () => eagle({ BROWN: '#3b2d26', WING: '#2a211c', PALE: '#8a6138', crest: 0, size: 0.76 }),
  dingo: () => canine({ COAT: '#cf9150', PALE: '#f5e6cc', DARK: '#4a3222', LEG: '#e2b883', size: 1.02, markerAt: 1.15, longer: 1.25, brush: 0.8, TAIL: '#f5e6cc' }),
  emu,
  // Arctic Tundra
  arctic_hare: () => rabbit({ FUR: '#eeeae2', PALE: '#ffffff', PINK: '#c9b7b0', TIPS: '#2b2827', ear: 0.9, size: 0.66 }),
  caribou: () => deer({ COAT: '#7c6450', PALE: '#ebe3d5', DARK: '#2c241f', HORN: '#cdb893', mane: '#ebe3d5', bothHorned: true, horns: 'tall', size: 1.05, markerAt: 2.3, stout: 1.08 }),
  dall_sheep: () => goat({ COAT: '#f6f2ea', SHADE: '#e3ddd0', DARK: '#4a423a', HORN: '#b79a6c', horn: 'ram', beard: false }),
  lemming: () => rabbit({ FUR: '#9a6a3c', PALE: '#d7a86a', PINK: '#8a5c3a', ear: 0.16, size: 0.36, markerAt: 0.65 }),
  snow_goose: () => goose({ BODY: '#f8f6f0', HEAD: '#f8f6f0', BREAST: '#f8f6f0', BILL: '#e58a7c', RING: '#f8f6f0', WING: '#f1eee6', FLASH: '#26262a', PALE: '#f8f6f0' }),
  arctic_fox: () => canine({ COAT: '#f1efe9', PALE: '#ffffff', DARK: '#2f2d2d', LEG: '#ebe8e1', ear: 0.75, muzzle: 0.2, size: 0.74, markerAt: 1.05, longer: 0.85, brush: 1.2, TIPS: '#e4e0d8' }),
  snowy_owl: () => owl({ BROWN: '#f7f6f1', WING: '#e6e4dc', PALE: '#ffffff', BEAK: '#3a3734', EYES: '#e2ad24', tufts: 0, size: 0.68 }),
  arctic_wolf: () => canine({ COAT: '#efece4', PALE: '#ffffff', DARK: '#3a3735', LEG: '#e3dfd5', TAIL: '#dcd7cb', TIPS: '#d6d1c6', size: 1.12, markerAt: 1.15, longer: 1.25, brush: 0.85 }),
  muskox: () => beast({ COAT: '#4a382c', PALE: '#a5937e', DARK: '#221a15', size: 1.3, markerAt: 1.65, stout: 1.22, leg: 0.38, neck: 0.22, up: 0, headSize: 1.05, shoulder: 0.18, horns: 'drooping', skirt: '#38291f', hump: '#a08a6e' }),
  // Desert
  desert_hare: () => rabbit({ FUR: '#d6b98c', PALE: '#fbf3e2', ear: 1.9, size: 0.56 }),
  dorcas: () => deer({ COAT: '#d3a066', PALE: '#fbf4e4', DARK: '#4a2f20', HORN: '#3a302a', horns: 'lyre', bothHorned: true, size: 0.8, markerAt: 1.7, SIDE: '#8c5a34' }),
  ibex: () => goat({ COAT: '#b58f63', SHADE: '#f0e3cc', DARK: '#2c241e', HORN: '#5a4a3a', horn: 2 }),
  jerboa: () => hopper({ COAT: '#d9b27a', PALE: '#fbf3e2', size: 0.36, markerAt: 0.75, ears: 1.45, feet: 1.2, tuft: '#fbf3e2', face: 0.7 }),
  marbled_duck: () => duck({ BODY: '#b5a489', HEAD: '#a8977c', BREAST: '#c4b497', BILL: '#33302e', RING: '#a8977c', WING: '#9a8a70', FLASH: '#d9ccb2', EYE: '#4a3a2c' }),
  fennec: () => canine({ COAT: '#e8c68f', PALE: '#fdf6e6', DARK: '#2e241d', LEG: '#f0d9b0', TIPS: '#e8b9a0', TAIL: '#4a382a', ear: 2.3, muzzle: 0.18, size: 0.6, markerAt: 1.05, longer: 0.9, brush: 1 }),
  eagle_owl: () => owl({ BROWN: '#c79a63', WING: '#a67c4d', PALE: '#f2e2c4', EYES: '#e08a24', tufts: 1.4 }),
  arabian_wolf: () => canine({ COAT: '#bda27c', PALE: '#ecdfc6', DARK: '#3b322a', LEG: '#cdb48e', ear: 1.3, size: 0.98, markerAt: 1.15, longer: 1.32, brush: 0.68 }),
  camel: () => beast({ COAT: '#c99a62', PALE: '#d9b384', DARK: '#6a4c30', size: 1.5, markerAt: 2.35, stout: 0.95, leg: 0.8, long: 0.9, neck: 0.66, up: 0.85, headSize: 0.8, muzzle: 1.4, hump: '#b5854f' }),
};
