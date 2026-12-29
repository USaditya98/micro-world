import * as THREE from 'three';

// Legs with joints. Each is told where its foot has to be, and bends its elbow and wrist, or its
// stifle and hock, so that it gets there. That keeps feet on the ground while the body moves.

const TURN = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// How the joints fold as a leg is drawn up, by how far (radians): elbow, wrist, or stifle, hock.
export const FOLDS = {
  fore: [-1.15, 1.75], hind: [1.0, -1.35], paw: [-1.35, 1.25],
  // An elephant kneels like a person.
  pillarFore: [-0.5, 1.5], pillarHind: [-0.55, 1.5],
};
// Lying down: how each joint is turned: shoulder or hip, elbow or stifle, wrist or hock, foot, and how
// far the leg leans and moves out to the side.
export const LYING = {
  // Folded under the chest, as deer do.
  tucked: [[1.05, -2.55, 3.0, 0.2, 0.06, 0.01], [-1.0, 2.03, -2.45, 0.3, 0.22, 0.095]],
  // Under a heavy body.
  heavy: [[0.6, -2.1, 3.0, 0.2, 0.02, 0], [-1.0, 2.03, -2.45, 0.3, 0.1, 0.07]],
  // Like a sphinx, with the forelegs out in front.
  sphinx: [[0.75, -2.3, 0.02, 1.5, 0.05, 0.015], [-0.67, 1.5, -2.09, 1.26, 0.2, 0.06]],
  bear: [[0.2, -1.5, 0, 1.3, 0.05, 0.04], [-0.2, 1.05, -2.2, 1.35, 0.15, 0.1]],
  kneeling: [[-0.25, -0.9, 2.5, 0.1, 0.1, 0.03], [-0.9, -0.45, 2.6, 0.1, 0.25, 0.05]],
};

// joints: where the elbow, the wrist and the ankle are, as [y, z] below the shoulder. The parts
// hang on the first bone; those beyond a joint move with it: see sharesAt in skin.js.
export function limb(bone, parent, [x, y, z], parts, { front, joints, sole, fold, loose = [0.05, 0.035, 0.02], short = (at) => (at.y < joints[1][0] ? 0.35 : 0.8) }) {
  const top = bone(parent, x, y, z, parts), bends = [];
  let last = top, from = [0, 0];
  joints.forEach(([jy, jz], i) => {
    const half = bone(last, 0, jy - from[0], jz - from[1]), whole = bone(half, 0, 0, 0);
    (top.userData.joints ??= []).push({ node: whole, half, along: (at) => jy - at.y, soft: loose[i] });
    bends.push([half, whole]);
    last = whole;
    from = [jy, jz];
  });
  top.userData.fur = short;
  const leg = { top, bends, front, side: Math.sign(x), x, y, z, ankle: joints[2], sole, fold, angles: [0, 0, 0, 0, 0] };
  // How long the leg is for each fold, and which way its foot then points.
  leg.table = [];
  for (let i = -5; i <= 24; i++) {
    const f = i / 24, a = fold[0] * f, b = a + fold[1] * f;
    const [[y0, z0], [y1, z1], [y2, z2]] = joints, reach = [y0 + turnY(y1 - y0, z1 - z0, a) + turnY(y2 - y1, z2 - z1, b), z0 + turnZ(y1 - y0, z1 - z0, a) + turnZ(y2 - y1, z2 - z1, b)];
    leg.table.push([Math.hypot(...reach), Math.atan2(reach[1], -reach[0]), f]);
  }
  leg.longest = Math.max(...leg.table.map(([r]) => r));
  return leg;
}
const turnY = (y, z, a) => y * Math.cos(a) - z * Math.sin(a), turnZ = (y, z, a) => y * Math.sin(a) + z * Math.cos(a);

// Bends a leg so that its ankle is at y, z below the shoulder. Gives the turn of each joint.
function bendTo({ table, fold, longest }, y, z, out) {
  const far = Math.min(longest, Math.hypot(y, z));
  let i = 1;
  while (i < table.length - 1 && !(table[i][0] <= far && table[i - 1][0] >= far)) i++;
  const [r0, p0, f0] = table[i - 1], [r1, p1, f1] = table[i], t = r0 === r1 ? 0 : Math.max(0, Math.min(1, (far - r0) / (r1 - r0))), f = mix(f0, f1, t);
  out[0] = mix(p0, p1, t) - Math.atan2(z, -y);
  out[1] = fold[0] * f;
  out[2] = fold[1] * f;
}

// When each foot leaves the ground, as a share of a stride: left and right front, left and right hind.
const WALK = [0.25, 0.75, 0, 0.5], TROT = [0.5, 1, 0, 0.5], GALLOP = [0.52, 0.66, 0, 0.13];
// How long a foot stays down, as a share of a stride.
export const downFor = (trot, run) => mix(mix(0.64, 0.5, trot), 0.36, run);

const into = (node, spot) => {
  const y = spot[0] - node.position.y, z = spot[1] - node.position.z, a = -node.rotation.x;
  spot[0] = turnY(y, z, a) / node.scale.y;
  spot[1] = turnZ(y, z, a) / node.scale.z;
};
const wanted = [0, 0, 0], spot = [0, 0];

// Stands, walks, trots, gallops and lies down. bodies: what each pair of legs hangs on, from the ground up.
// stride: how far one stride goes. lying: one of LYING. wide: how far apart grazing forelegs stand.
export function stepLegs(legs, { walk = 0, trot = 0, run = 0, rest = 0, gait = 0, stride = 1, lift = 0.14, lying = LYING.tucked, wide = 0 }, fore, rear) {
  const down = downFor(trot, run), reach = stride * down * 0.5;
  legs.forEach((leg, i) => {
    const phase = (((gait + mix(mix(WALK[i], TROT[i], trot), GALLOP[i], run)) % 1) + 1) % 1;
    const hang = leg.front ? fore : rear, inAir = phase > down ? (phase - down) / (1 - down) : 0;
    // Back along the ground at the speed of the land, and forward through the air.
    const along = inAir ? mix(-reach, reach, smooth(inAir)) : mix(reach, -reach, phase / down);
    const high = inAir ? Math.sin(Math.PI * inAir ** 0.85) * lift * (1 + run * 1.1) : 0;
    const home = leg.home ??= homeOf(leg, hang);
    spot[0] = home[0] + high * walk;
    spot[1] = home[1] + along * walk + (leg.front ? wide * (i ? 1 : -1) : 0);
    let tilt = 0;
    for (const node of hang) { into(node, spot); tilt += node.rotation.x; }
    bendTo(leg, spot[0] - leg.y, spot[1] - leg.z, wanted);
    const { angles } = leg, bed = lying[leg.front ? 0 : 1];
    // The foot is flat on the ground, and hangs down as it swings.
    const foot = -(wanted[0] + wanted[1] + wanted[2] + tilt) + (inAir ? Math.sin(Math.PI * Math.min(1, inAir * 1.25)) * 0.75 * walk : 0);
    angles[0] = mix(wanted[0], bed[0], rest);
    angles[1] = mix(wanted[1], bed[1], rest);
    angles[2] = mix(wanted[2], bed[2], rest);
    angles[3] = mix(Math.max(-1.3, Math.min(1.3, foot)), bed[3], rest);
    leg.top.rotation.x = angles[0];
    leg.top.rotation.z = leg.side * bed[4] * rest;
    leg.top.position.x = leg.x + leg.side * bed[5] * rest;
    leg.bends.forEach(([half, whole], k) => { half.rotation.x = whole.rotation.x = angles[k + 1] / 2; });
  });
}
// Where the ankle is when the animal just stands, in the space of the whole animal.
function homeOf(leg, hang) {
  let y = leg.y + leg.ankle[0], z = leg.z + leg.ankle[1];
  for (const node of [...hang].reverse()) { y += node.userData.home[0]; z += node.userData.home[1]; }
  return [y, z];
}
// Remembers where a bone is when the animal stands.
export const standing = (node) => { node.userData.home = [node.position.y, node.position.z]; return node; };
