// The camp of the forest walk: where a fire can burn and a tent can stand. Distances are in
// squares. Neither is part of the world: a campfire never spreads, and both are gone after the walk.
export const CAMP = {
  // How far in front of someone each is put up, the ground it takes up, how steep that may be,
  // and how far any part of it may be above or below an even slope.
  fire: { ahead: 1.25, half: [0.42, 0.42], room: 0.55, steep: 0.34, rough: 0.1 },
  tent: { ahead: 1.95, half: [0.8, 1.05], room: 0.16, steep: 0.36, rough: 0.16 },
  // Cold rings of stones this close are used again, and how far a log is rolled up to the flames.
  ring: 2.6, seat: 1.45,
  // How close the door of the tent is to go in, and the fire to be put out.
  door: 1.25, tends: 2.4,
  // Rain harder than this puts a fire out.
  drowns: 0.45,
};

const NO = {
  edge: 'There is no room here.', wet: 'The ground is too wet here. Look for a dry place.', tree: 'Too close to a tree. Look for an open place.',
  steep: 'The ground is not flat enough here.', taken: 'Something is in the way here.', rain: 'It rains too hard for a fire. Wait until it stops.', ice: 'Not on the ice.',
};

// How the ground lies under a thing: its height in the middle, how much it rises for each square ahead
// and to the right, and how far it is from being even. null where there is none.
export function lieOf(kind, { x, y, yaw }, footing) {
  const { half: [wide, long] } = CAMP[kind], sin = Math.sin(yaw), cos = Math.cos(yaw), spots = [];
  for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) {
    const along = u * long, side = v * wide, place = footing(x + sin * along + cos * side, y - cos * along + sin * side);
    if (!place) return null;
    spots.push({ along, side, h: place.h, deep: place.deep });
  }
  const sum = (of) => spots.reduce((all, spot) => all + of(spot), 0), h = sum((s) => s.h) / spots.length;
  const ahead = sum((s) => s.along * s.h) / sum((s) => s.along ** 2), right = sum((s) => s.side * s.h) / sum((s) => s.side ** 2);
  return { h, ahead, right, rough: Math.max(...spots.map((s) => Math.abs(s.h - h - s.along * ahead - s.side * right))), deep: Math.max(...spots.map((s) => s.deep)) };
}

// Whether a thing can stand at a place. Returns why not, or null. ground: { footing, trunks, things, iced }
export function whyNot(kind, { x, y, yaw }, { footing, trunks, things = [], iced = () => false }) {
  const { half: [wide, long], room, steep, rough } = CAMP[kind], sin = Math.sin(yaw), cos = Math.cos(yaw), lie = lieOf(kind, { x, y, yaw }, footing);
  if (!lie) return NO.edge;
  if (iced(x, y)) return NO.ice;
  if (lie.deep > 0) return NO.wet;
  const far = (it) => {
    const dx = it.x - x, dy = it.y - y, along = Math.abs(dx * sin - dy * cos), side = Math.abs(dx * cos + dy * sin);
    return Math.hypot(Math.max(0, along - long), Math.max(0, side - wide));
  };
  if (trunks.some((trunk) => far(trunk) < trunk.r + room)) return NO.tree;
  if (things.some((thing) => far(thing) < thing.r + 0.1)) return NO.taken;
  return Math.hypot(lie.ahead, lie.right) > steep || lie.rough > rough ? NO.steep : null;
}

// Looks for the best place in front of someone: straight ahead first, and a little aside if
// something is in the way there. Returns { x, y, yaw } or { no: why not }.
export function siteFor(kind, me, ground) {
  const { ahead } = CAMP[kind];
  if (kind === 'fire') {
    if (ground.rain > CAMP.drowns) return { no: NO.rain };
    // Rings of cold stones wait for a fire in front of every log.
    const ring = (ground.rings ?? []).map((at) => ({ ...at, far: Math.hypot(at.x - me.x, at.y - me.y) })).sort((a, b) => a.far - b.far)[0];
    if (ring?.far < CAMP.ring) return { x: ring.x, y: ring.y, yaw: ring.yaw, ring: true };
  }
  let no = null;
  for (const more of [0, 0.4, 0.8]) for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
    const yaw = me.yaw + turn, far = ahead + more, at = { x: me.x + Math.sin(yaw) * far, y: me.y - Math.cos(yaw) * far, yaw };
    const why = whyNot(kind, at, ground);
    if (!why) return at;
    no ??= why;
  }
  return { no };
}

// Where a log can lie beside a fire, so that whoever sits on it looks into the flames. null: no room.
export function logFor(fire, me, ground) {
  const from = Math.atan2(me.x - fire.x, fire.y - me.y);
  for (const turn of [0.9, -0.9, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
    const a = from + turn, x = fire.x + Math.sin(a) * CAMP.seat, y = fire.y - Math.cos(a) * CAMP.seat, place = ground.footing(x, y), under = ground.footing(fire.x, fire.y);
    if (!place || place.deep > 0 || Math.abs(place.h - under.h) > 0.3) continue;
    const near = (it, room) => Math.hypot(it.x - x, it.y - y) < it.r + room;
    if (ground.trunks.some((trunk) => near(trunk, 0.6)) || (ground.things ?? []).some((thing) => near(thing, 0.7)) || Math.hypot(me.x - x, me.y - y) < 0.75) continue;
    return { x, y, yaw: a + Math.PI };
  }
  return null;
}
// The way out of a tent, and the ground it takes up, as round pieces nobody walks through.
export const doorOf = ({ x, y, yaw }) => ({ x: x - Math.sin(yaw) * 1.45, y: y + Math.cos(yaw) * 1.45 });
export const tentBlocks = ({ x, y, yaw }) => [-0.62, 0, 0.62].map((t) => ({ x: x + Math.sin(yaw) * t, y: y - Math.cos(yaw) * t, r: 0.68 }));
