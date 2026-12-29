import { calm } from '../core/calm.js';
import { createWheel, nearestOn } from '../core/drive.js';
import { METRES } from '../core/field.js';
import { createDriver, kmh, SAFARI } from '../core/safari.js';
import { SPECIES } from '../data/species.js';

// Where the camera is on a safari, in the order in which C goes through them.
export const VIEWS = ['guest', 'behind', 'free'];
const KEY = 'micro-world.drives';
const NAMES = { guest: 'Passenger view', behind: 'Behind the jeep', free: 'Free look' };
const BACK = { behind: 5, free: 6.5, least: 3.4, most: 12 };
// How long the camera leaves the view to whoever has just moved it, in milliseconds.
const HANDS_OFF = 2600;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const an = (name) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

const TROUBLE = { water: 'The water is too deep for the jeep.', steep: 'Too steep for the jeep.', edge: 'The land ends here.' };

// A safari. Either the player drives the jeep wherever it can go, or its driver takes it along
// the road, and whoever sits beside them looks around.
// This knows how the jeep moves and where the camera goes; walk.js does the rest, as on foot.
export function createRide({ view, isKnown, tell }) {
  let world = null, driver = null, now = null, looks = 'guest', back = { ...BACK }, touched = 0, sign = null, told = null, slowed = 0;
  // The wheel while the player holds it, what they last ran into, and how far the jeep still is
  // from where the driver wants it.
  let route = null, wheel = null, hurt = 0, drift = null, clock = 0;
  let drives = true;
  try { drives = localStorage.getItem(KEY) !== 'driver'; } catch { /* The player drives, then. */ }
  const seat = (from) => createWheel(route, { footing: view.footing, trunks: view.trunks }, from);

  // Animals the driver can see from the road, with those that are new to the journal marked.
  function inSight(x, y) {
    return world.organisms.filter((o) => o.alive && Math.hypot(o.x + 0.5 - x, o.y + 0.5 - y) < SAFARI.sees && !SPECIES[o.speciesId].flies && !view.hides(o)).map((o) => ({ id: o.id, speciesId: o.speciesId, x: o.x + 0.5, y: o.y + 0.5, fresh: !isKnown(o.speciesId) }));
  }

  // Returns false where there is no room for a road.
  function begin(next, road, me) {
    world = next;
    route = road;
    // The road is joined where it is closest.
    driver = createDriver(route, nearestOn(route, me).at);
    now = driver.update(0);
    wheel = drives ? seat(now) : null;
    if (wheel) now = wheel.update(0);
    drift = null;
    hurt = 0;
    looks = wheel ? 'behind' : 'guest';
    back = { ...BACK };
    sign = told = null;
    touched = 0;
    slowed = 0;
    Object.assign(me, { x: now.x, y: now.y, yaw: now.yaw, facing: now.yaw, tilt: wheel ? -0.16 : -0.05, speed: 0, far: 0, grounded: true, wet: false });
  }

  // hands: { gas, turn, brake } of whoever drives themselves.
  function move(dt, me, time, hands) {
    const was = now.yaw;
    clock += dt;
    now = (wheel ?? driver).update(dt, ...(wheel ? [hands] : []), inSight(now.x, now.y));
    if (drift) {
      // The driver steers back to the middle of the road.
      const left = Math.exp(-dt * 1.1);
      for (const key of ['x', 'y', 'yaw']) { drift[key] *= left; now[key] += drift[key]; }
      if (Math.hypot(drift.x, drift.y) < 0.01 && Math.abs(drift.yaw) < 0.01) drift = null;
    }
    Object.assign(me, { x: now.x, y: now.y, h: view.footing(now.x, now.y)?.h ?? me.h, speed: Math.abs(now.speed), far: Math.abs(now.far), facing: now.yaw });
    if (wheel) { drivesOn(dt, me, time, was); return; }
    // The view turns with the jeep, but for a free look.
    if (looks !== 'free') me.yaw += wrap(now.yaw - was);
    slowed = now.speed < 0.2 ? slowed + dt : 0;
    if (now.zone !== sign) {
      sign = now.zone;
      if (sign) tell(`${sign.name}: ${sign.says}`);
    }
    const stop = now.reason === 'waits' || now.reason === 'blocked' ? `${now.reason}${now.watched?.id}` : null;
    if (stop && stop !== told && now.watched) tell(now.reason === 'waits' ? `${SPECIES[now.watched.speciesId].name} ahead. The driver stops so you can watch.` : `${an(SPECIES[now.watched.speciesId].name).replace(/^a/, 'A')} is on the road. The driver waits.`);
    told = stop;
    // While nobody moves the camera, it turns a little to whatever there is to see.
    if (looks === 'free' || calm.matches || time - touched < HANDS_OFF) return;
    const seen = now.watched && now.speed < 2 ? Math.atan2(now.watched.x - now.x, now.y - now.watched.y) : now.zone?.look ?? null;
    const side = seen === null ? 0 : Math.max(-1.25, Math.min(1.25, wrap(seen - now.yaw)));
    me.yaw += wrap(now.yaw + side * 0.8 - me.yaw) * (1 - Math.exp(-dt * 0.9));
    me.tilt += (-0.06 - me.tilt) * (1 - Math.exp(-dt * 0.6));
  }

  function drivesOn(dt, me, time, was) {
    slowed = Math.abs(now.speed) < 0.2 ? slowed + dt : 0;
    if (now.zone !== sign) { sign = now.zone; if (sign) tell(`${sign.name}: ${sign.says}`); }
    if (TROUBLE[now.hit] && clock > hurt) tell(TROUBLE[now.hit]);
    if (now.hit) hurt = clock + 2.5;
    const stop = now.reason === 'blocked' ? now.watched.id : null;
    if (stop !== null && stop !== told) tell(`${an(SPECIES[now.watched.speciesId].name).replace(/^a/, 'A')} is in the way. Wait, or sound the horn.`);
    if (stop !== null) told = stop;
    if (looks === 'free') return;
    // From the seat the view is bolted to the jeep. From behind it swings round a little later.
    if (looks === 'guest') me.yaw += wrap(now.yaw - was);
    if (time - touched < HANDS_OFF * (Math.abs(now.speed) > 0.6 ? 0.45 : 1)) return;
    const quick = calm.matches ? 9 : looks === 'guest' ? 3 : 2.6;
    me.yaw += wrap(now.yaw + (looks === 'guest' ? now.steer * 0.35 : 0) - me.yaw) * (1 - Math.exp(-dt * quick));
    if (Math.abs(now.speed) > 0.6) me.tilt += ((looks === 'guest' ? -0.27 : -0.16) - me.tilt) * (1 - Math.exp(-dt * 1.2));
  }
  // Hands the wheel over, one way or the other. True: the jeep was brought back to the road for that.
  function swap(me) {
    drives = !wheel;
    try { localStorage.setItem(KEY, drives ? 'player' : 'driver'); } catch { /* Lasts until the page closes. */ }
    told = null;
    touched = 0;
    if (drives) {
      wheel = seat(now);
      drift = null;
      if (looks === 'guest') { looks = 'behind'; me.tilt = -0.16; }
      return false;
    }
    const { at, far, yaw } = nearestOn(route, now), turn = wrap(now.yaw - yaw);
    wheel = null;
    driver = createDriver(route, at);
    const next = driver.update(0), jump = far > 1.2 || Math.abs(turn) > 1;
    drift = jump ? null : { x: now.x - next.x, y: now.y - next.y, yaw: wrap(now.yaw - next.yaw) };
    if (jump) { now = next; me.yaw = now.yaw; Object.assign(me, { x: now.x, y: now.y, facing: now.yaw, h: view.footing(now.x, now.y)?.h ?? me.h }); }
    looks = 'guest';
    me.tilt = -0.05;
    if (!jump) me.yaw = now.yaw;
    return jump;
  }

  const REASONS = { photo: 'Stopped for a photo', paused: 'Standing still', sight: 'Slowing for the view', animals: 'Slowing for wildlife', around: 'Driving around' };
  return {
    begin, move, swap,
    end() { driver = wheel = null; },
    // Whether the player holds the wheel.
    get own() { return Boolean(driver && wheel); },
    honk() { wheel?.honk(); },
    get on() { return Boolean(driver); },
    get now() { return now; },
    get looks() { return looks; },
    // The one it drives through just now.
    get sight() { return sign?.name ?? null; },
    // How far behind the camera is, and whether it is high enough to see over the jeep.
    get away() { return looks === 'guest' ? 0 : back[looks]; },
    get quiet() { return slowed > 1.2; },
    touch(time) { touched = time; },
    change(me) {
      looks = VIEWS[(VIEWS.indexOf(looks) + 1) % VIEWS.length];
      me.tilt = looks === 'guest' ? (wheel ? -0.27 : -0.05) : -0.16;
      if (looks === 'guest') me.yaw = now.yaw;
      tell(looks === 'free' ? `${NAMES.free}. Drag to look around the jeep.` : wheel && looks === 'guest' ? 'At the wheel.' : `${NAMES[looks]}.`);
    },
    zoom(times) { if (looks !== 'guest') back[looks] = Math.max(BACK.least, Math.min(BACK.most, back[looks] * times)); },
    gear(id) { if (!wheel) driver.set(id); },
    faster(by) { if (wheel) return; const all = Object.keys(SAFARI.speeds), i = all.indexOf(driver.choice) + by; if (all[i]) driver.set(all[i]); },
    stop() { if (wheel) return; driver.stopForPhoto(); if (driver.photo) tell('The jeep stops. Take your time.'); },
    // What stands in the cards.
    cards(driven, dry) {
      const { reason, speed, watched, next, zone, choice, photo } = now, name = watched && SPECIES[watched.speciesId].name;
      const stance = wheel ? (reason === 'blocked' ? `${name} in the way` : now.onRoad ? 'You drive, on the road' : 'You drive, off the road') : null;
      return {
        pace: `Speed: ${kmh(Math.abs(speed))} km/h (${speed < -0.05 ? 'Backing up' : speed < 0.05 ? 'Standing' : speed > SAFARI.speeds.slow + 0.4 ? (wheel ? 'Driving' : 'Cruising') : 'Slow'})`,
        stance: stance ?? (reason === 'waits' ? `Stopped for ${name}` : reason === 'blocked' ? `${name} on the road` : REASONS[reason] ?? 'On the road'),
        ground: zone ? `At: ${zone.name}` : next ? `Next: ${next.zone.name} (${Math.round((next.far * METRES) / 10) * 10} m)` : `Road: Dirt track (${dry ? 'Dry' : 'Muddy'})`,
        walked: driven, gear: choice, photo, sight: Boolean(zone) && !photo,
      };
    },
  };
}
