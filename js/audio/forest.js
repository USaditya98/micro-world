import { heardFrom, warningOf } from '../data/voices.js';

const EARSHOT = 20;
// Birdsong by day and crickets on warm nights, made from short gliding tones.
// Each song is a list of notes: [start, length, from, to] in seconds and hertz.
const SONGS = [
  () => [0, 0.26, 0.52].flatMap((t) => [[t, 0.11, 4300, 4150], [t + 0.13, 0.1, 3350, 3250]]),
  () => Array.from({ length: 4 + Math.floor(Math.random() * 4) }, (_, i) => [i * 0.12, 0.09, 3000 + Math.random() * 1500, 3200 + Math.random() * 1700]),
  () => [[0, 0.5, 2900, 2550], [0.62, 0.14, 3500, 3600], [0.8, 0.14, 3500, 3600]],
  () => [[0, 0.22, 560, 600], [0.3, 0.42, 640, 560], [0.85, 0.3, 540, 520]],
];

export function createForest(context, output, footstep, burn = () => {}) {
  const gain = (value) => { const node = context.createGain(); node.gain.value = value; return node; };
  // A faint echo sets the birds back among the trees.
  const birds = gain(1);
  const echo = context.createDelay(1);
  echo.delayTime.value = 0.19;
  birds.connect(output);
  birds.connect(echo).connect(gain(0.28)).connect(output);

  let nextBird = 0;
  let nextCricket = 0;

  function note(start, length, from, to, level, target) {
    const wave = context.createOscillator();
    wave.frequency.setValueAtTime(from, start);
    wave.frequency.exponentialRampToValueAtTime(to, start + length);
    const shape = gain(0);
    shape.gain.setValueAtTime(0, start);
    shape.gain.linearRampToValueAtTime(level, start + length * 0.25);
    shape.gain.linearRampToValueAtTime(0, start + length);
    wave.connect(shape).connect(target);
    wave.start(start);
    wave.stop(start + length + 0.02);
  }

  function song(start) {
    const place = context.createStereoPanner();
    place.pan.value = Math.random() * 1.6 - 0.8;
    place.connect(birds);
    const pick = SONGS[Math.floor(Math.random() * SONGS.length)]();
    // Some birds are close, and most are further off.
    const level = 0.012 + Math.random() ** 2 * 0.035;
    const pitch = 0.92 + Math.random() * 0.16;
    for (const [t, length, from, to] of pick) note(start + t, length, from * pitch, to * pitch, level, place);
  }

  // Writes sounds a little ahead of time. warm is false in winter weather.
  function playUntil(time, { night, wet, warm }) {
    const now = context.currentTime + 0.05;
    nextBird = Math.max(nextBird, now);
    nextCricket = Math.max(nextCricket, now);
    while (nextBird < time) {
      if (!night && !wet) song(nextBird);
      nextBird += (warm ? 1.4 : 5) + Math.random() * (warm ? 4.5 : 9);
    }
    while (nextCricket < time) {
      if (night && !wet && warm) for (const t of [0, 0.05, 0.1]) note(nextCricket + t, 0.035, 4250, 4300, 0.007, output);
      nextCricket += 0.62 + Math.random() * 0.12;
    }
  }

  // Footsteps, and the calls of animals nearby, from the side on which they stand.
  let strides = 0, dips = 0, nextSnap = 0, nextCall = 0, warned = null, cued = null, welcomed = true, listened = false;
  // Bees hum louder the closer they are.
  let hum = null;
  function buzz(bee) {
    if (!hum && !bee) return;
    if (!hum) {
      hum = { wave: context.createOscillator(), tone: context.createBiquadFilter(), place: context.createStereoPanner(), level: gain(0) };
      hum.wave.type = 'sawtooth';
      hum.wave.frequency.value = 215;
      Object.assign(hum.tone, { type: 'bandpass' }).frequency.value = 480;
      hum.wave.connect(hum.tone).connect(hum.place).connect(hum.level).connect(output);
      hum.wave.start();
    }
    const now = context.currentTime;
    hum.level.gain.setTargetAtTime(bee ? 0.05 * Math.max(0, 1 - bee.far / 5) ** 2 : 0, now, 0.15);
    if (!bee) return;
    hum.place.pan.setTargetAtTime(bee.side * 0.8, now, 0.1);
    hum.wave.frequency.setTargetAtTime(205 + Math.random() * 30, now, 0.08);
  }

  // A diesel engine: a deep uneven hum that rises with the speed. It dies down while the jeep
  // stands at a view, and then the birds seem louder.
  let motor = null;
  function engine(state) {
    if (!motor && !state) return;
    const now = context.currentTime;
    if (!motor) {
      motor = { low: context.createOscillator(), high: context.createOscillator(), knock: context.createOscillator(), beat: gain(0.3), tone: context.createBiquadFilter(), level: gain(0) };
      motor.low.type = 'sawtooth'; motor.high.type = 'square'; motor.knock.type = 'sine';
      Object.assign(motor.tone, { type: 'lowpass' }).frequency.value = 160;
      const pulse = gain(0.75);
      motor.knock.connect(motor.beat).connect(pulse.gain);
      motor.low.connect(pulse);
      motor.high.connect(gain(0.35)).connect(pulse);
      pulse.connect(motor.tone).connect(motor.level).connect(output);
      for (const wave of [motor.low, motor.high, motor.knock]) wave.start();
    }
    const speed = state?.speed ?? 0, turns = 31 + Math.min(4, speed) * 9 + Math.sin(now * 1.7) * 0.7;
    motor.low.frequency.setTargetAtTime(turns, now, 0.25);
    motor.high.frequency.setTargetAtTime(turns * 2.01, now, 0.25);
    motor.knock.frequency.setTargetAtTime(turns / 2.6, now, 0.25);
    motor.tone.frequency.setTargetAtTime(130 + speed * 45, now, 0.3);
    motor.level.gain.setTargetAtTime(state?.on ? 0.05 + Math.min(4, speed) * 0.012 : 0, now, state?.on ? 0.35 : 0.7);
    // Two reeds that do not quite agree.
    if (state?.horn && !motor.honked) for (const pitch of [372, 441]) {
      const reed = context.createOscillator(), loud = gain(0), soft = context.createBiquadFilter();
      reed.type = 'sawtooth';
      reed.frequency.value = pitch;
      soft.frequency.value = 1500;
      reed.connect(soft).connect(loud).connect(output);
      for (const [at, value] of [[0, 0.05], [0.16, 0], [0.26, 0.05], [0.6, 0]]) loud.gain.setTargetAtTime(value, now + at, 0.018);
      reed.start(now);
      reed.stop(now + 0.9);
    }
    motor.honked = Boolean(state?.horn);
    birds.gain.setTargetAtTime(state ? (state.on ? 0.85 : 1.7) : 1, now, 0.8);
  }

  function near({ x, y, yaw, steps, wet, ground, animals, bee, onCall, listening = false, cue = null, warning = null, splashes = null, fire = null }, night) {
    // Not left to chance, unlike the other calls.
    if (warning && warning !== warned) { warned = warning; callFrom(warning.of, warningOf(warning.of.speciesId), { x, y, yaw }, 0.13, onCall); nextCall = Math.max(nextCall, context.currentTime + 2.5); }
    // Whoever listens hears more, from further away.
    if (listening && !listened) nextCall = Math.min(nextCall, context.currentTime + 0.3);
    listened = listening;
    // Somewhere worth seeing, something calls soon.
    if (cue !== cued) { cued = cue; if (cue) { nextCall = Math.min(nextCall, context.currentTime + 0.8); welcomed = false; } }
    const earshot = EARSHOT * (listening || !welcomed ? 1.6 : 1);
    buzz(bee);
    if (steps === null) strides = 0;
    else if (Math.floor(steps / 0.72) !== strides) {
      if (strides) footstep(ground);
      strides = Math.floor(steps / 0.72);
    }
    // Each stroke of the paddle.
    if (splashes !== null && splashes > dips) footstep('paddle');
    dips = splashes ?? 0;
    const now = context.currentTime, warmth = fire ? Math.max(0, 1 - fire.far / 11) ** 2 : 0;
    burn(warmth);
    if (warmth > 0.01 && now > nextSnap) {
      nextSnap = now + 0.05 + Math.random() ** 2 * 0.55;
      footstep('crackle', Math.min(1, warmth * 1.6), fire.side * 0.7);
    }
    if (now < nextCall) return;
    nextCall = now + (listening ? 1.4 + Math.random() * 1.6 : 3 + Math.random() * 6);
    const callers = animals.filter((o) => {
      const voice = o.alive && heardFrom(o.speciesId);
      return voice && (!voice.night || night) && Math.hypot(o.x - x, o.y - y) < earshot && !['sleep', 'rest', 'hide', 'stalk'].includes(o.state);
    });
    if (!callers.length) return;
    welcomed = true;
    const caller = callers[Math.floor(Math.random() * callers.length)];
    const away = Math.hypot(caller.x - x, caller.y - y);
    callFrom(caller, heardFrom(caller.speciesId).notes, { x, y, yaw }, (0.075 * (1 - away / earshot) + 0.008) * (listening ? 1.5 : 1), onCall);
  }
  // From the side where the animal is.
  function callFrom(caller, notes, { x, y, yaw }, level, onCall) {
    const place = context.createStereoPanner(), pitch = 0.94 + Math.random() * 0.12, now = context.currentTime;
    place.pan.value = Math.sin(Math.atan2(caller.x - x, y - caller.y) - yaw) * 0.85;
    place.connect(birds);
    onCall?.(caller);
    for (const [t, length, from, to] of notes) note(now + 0.05 + t, length, from * pitch, to * pitch, level, place);
  }

  // One call, close by and clear. Overtones let small speakers carry the deep ones.
  function call(notes, target) {
    const start = context.currentTime + 0.06;
    for (const [t, length, from, to] of notes) {
      const deep = Math.max(from, to) < 800;
      const tones = deep ? [[1, 0.2], [2, 0.12], [3, 0.08], [4, 0.04]] : [[1, 0.13]];
      for (const [times, level] of tones) note(start + t, length, from * times, to * times, level, target);
    }
    return Math.max(...notes.map(([t, length]) => t + length));
  }

  return { playUntil, near, call, buzz, engine };
}
