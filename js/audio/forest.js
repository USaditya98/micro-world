import { CALLS, VOICES } from '../data/walker.js';

const EARSHOT = 20;
// Birdsong by day and crickets on warm nights, made from short gliding tones.
// Each song is a list of notes: [start, length, from, to] in seconds and hertz.
const SONGS = [
  () => [0, 0.26, 0.52].flatMap((t) => [[t, 0.11, 4300, 4150], [t + 0.13, 0.1, 3350, 3250]]),
  () => Array.from({ length: 4 + Math.floor(Math.random() * 4) }, (_, i) => [i * 0.12, 0.09, 3000 + Math.random() * 1500, 3200 + Math.random() * 1700]),
  () => [[0, 0.5, 2900, 2550], [0.62, 0.14, 3500, 3600], [0.8, 0.14, 3500, 3600]],
  () => [[0, 0.22, 560, 600], [0.3, 0.42, 640, 560], [0.85, 0.3, 540, 520]],
];

export function createForest(context, output, footstep) {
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
  let strides = 0, nextCall = 0;
  function near({ x, y, yaw, steps, wet, animals }, night) {
    if (steps === null) strides = 0;
    else if (Math.floor(steps / 0.72) !== strides) {
      if (strides) footstep(wet);
      strides = Math.floor(steps / 0.72);
    }
    const now = context.currentTime;
    if (now < nextCall) return;
    nextCall = now + 3 + Math.random() * 6;
    const callers = animals.filter((o) => {
      const voice = CALLS[VOICES[o.speciesId]];
      return o.alive && voice && (!voice.night || night) && Math.hypot(o.x - x, o.y - y) < EARSHOT && !['sleep', 'rest', 'hide', 'stalk'].includes(o.state);
    });
    if (!callers.length) return;
    const caller = callers[Math.floor(Math.random() * callers.length)];
    const away = Math.hypot(caller.x - x, caller.y - y), side = Math.sin(Math.atan2(caller.x - x, y - caller.y) - yaw);
    const place = context.createStereoPanner();
    place.pan.value = side * 0.85;
    place.connect(birds);
    const pitch = 0.94 + Math.random() * 0.12, level = 0.075 * (1 - away / EARSHOT) + 0.008;
    for (const [t, length, from, to] of CALLS[VOICES[caller.speciesId]].notes) note(now + 0.05 + t, length, from * pitch, to * pitch, level, place);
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

  return { playUntil, near, call };
}
