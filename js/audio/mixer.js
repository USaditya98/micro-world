import { isSnowing, windOf } from '../simulation/weather.js';

const FADE = 0.7;

// How loud each sound should be, from 0 to 1. Light rain is a soft patter, hard
// rain a deep roar, and a storm rumbles underneath. Snow falls silently.
export function levelsFor(weather, running) {
  if (!running) return { wind: 0, rain: 0, patter: 0, roar: 0, rumble: 0 };
  const rain = isSnowing(weather) ? 0 : weather.rain;
  return {
    wind: windOf(weather),
    rain,
    patter: rain && Math.min(1, 0.35 + rain) * (1 - Math.max(0, rain - 0.6)),
    roar: Math.max(0, (rain - 0.35) / 0.65) ** 1.3,
    rumble: weather.type === 'storm' && rain ? rain : 0,
  };
}

// A few seconds of single drops, each a very short tick, played round and round.
function dropsOn(context) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, rate * 7, rate);
  const samples = buffer.getChannelData(0);
  for (let k = 0; k < 420; k++) {
    const from = Math.floor(Math.random() * (samples.length - rate * 0.02));
    const loud = 0.15 + Math.random() ** 3 * 0.85;
    const fade = rate * (0.0015 + Math.random() * 0.004);
    const pitch = (1500 + Math.random() * 2600) * 2 * Math.PI / rate;
    for (let i = 0; i < fade * 5; i++) samples[from + i] += Math.sin(i * pitch) * Math.exp(-i / fade) * loud;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

// Wind, rain and thunder are all shaped from the same few seconds of noise, so
// there are no sound files to load and everything works offline.
export function createMixer(context) {
  const noise = context.createBuffer(1, context.sampleRate * 5, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  const master = context.createGain();
  // Keeps thunder over heavy rain from distorting.
  const limiter = context.createDynamicsCompressor();
  master.connect(limiter).connect(context.destination);
  // Weather has its own volume, apart from the music.
  const weather = context.createGain();
  weather.connect(master);

  const filter = (type, frequency, Q = 0.7) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = Q;
    return node;
  };
  const gain = (value) => { const node = context.createGain(); node.gain.value = value; return node; };
  const play = (rate, offset = 0) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = rate;
    source.start(0, offset);
    return source;
  };
  // Slowly moves a value up and down, which is what makes gusts.
  const drift = (param, speed, depth) => {
    const wave = context.createOscillator();
    wave.frequency.value = speed;
    wave.connect(gain(depth)).connect(param);
    wave.start();
  };

  const wind = gain(0);
  wind.connect(weather);
  const windTones = [[340, 0.13, 130, 1], [620, 0.21, 240, 0.45]].map(([frequency, speed, sweep, volume], i) => {
    const band = filter('bandpass', frequency, 1.4);
    const swell = gain(volume);
    play(0.8 + i * 0.13, i * 1.7).connect(band).connect(swell).connect(wind);
    drift(band.frequency, speed, sweep);
    drift(swell.gain, speed * 0.61, volume * 0.45);
    return band;
  });

  const layer = (...chain) => {
    const volume = gain(0);
    chain.reduce((from, to) => from.connect(to)).connect(volume);
    volume.connect(weather);
    return volume;
  };
  // Light rain: a thin hiss under single drops on leaves.
  const hiss = layer(play(1, 0.9), filter('highpass', 2400), filter('lowpass', 7500));
  const drops = layer(dropsOn(context), filter('bandpass', 2600, 0.6));
  // Hard rain: a broad, deep roar that swells and falls.
  const roar = layer(play(0.8, 2.3), filter('lowpass', 2600), filter('highpass', 180));
  const swell = gain(1);
  roar.disconnect();
  roar.connect(swell).connect(weather);
  drift(swell.gain, 0.11, 0.18);
  // Storms: a low rumble that is felt more than heard.
  const rumble = layer(play(0.35, 3.1), filter('lowpass', 95));

  // Water running over stones, heard only from close by.
  const brook = layer(play(1.15, 1.9), filter('bandpass', 1150, 0.5));
  drift(brook.gain, 0.37, 0.004);
  let flowing = -1;
  function setWater(level) {
    const next = Math.round(level * 50) / 50;
    if (next === flowing) return;
    flowing = next;
    brook.gain.setTargetAtTime(next * 0.085, context.currentTime, 0.4);
  }

  // One footstep, made of short bursts of noise: [start, length, pitch, sharpness, level].
  const STEPS = {
    grass: () => [[0, 0.15, 480, 0.8, 0.05]],
    water: () => [[0, 0.3, 900, 0.8, 0.11]],
    // One stroke of a swimmer, and of a paddle: in, along, and the drops that fall off it.
    swim: () => [[0, 0.5, 560, 0.6, 0.075], [0.14, 0.42, 1250, 0.7, 0.05]],
    paddle: () => [[0, 0.14, 480, 1, 0.08], [0.07, 0.62, 860, 0.6, 0.06], ...Array.from({ length: 4 }, (_, i) => [0.95 + i * 0.11 + Math.random() * 0.06, 0.05, 2100 + Math.random() * 1500, 3, 0.02])],
    // A twig that snaps in the flames.
    crackle: () => [[0, 0.012 + Math.random() * 0.03, 1700 + Math.random() * 3200, 1.1, 0.03 + Math.random() ** 3 * 0.16]],
    puddle: () => [[0, 0.2, 1150, 0.9, 0.085], [0.05, 0.16, 2100, 1.2, 0.03]],
    // Dry leaves crackle, a few at a time.
    leaves: () => [[0, 0.14, 1500, 0.6, 0.045], ...Array.from({ length: 5 }, () => [Math.random() * 0.17, 0.03 + Math.random() * 0.03, 2600 + Math.random() * 3200, 1.6, 0.04 + Math.random() * 0.045])],
    // Snow creaks as it is pressed together.
    snow: () => [[0, 0.24, 1050, 2.2, 0.06], [0.06, 0.16, 1700, 3, 0.04]],
    sand: () => [[0, 0.2, 700, 0.6, 0.035]],
    mud: () => [[0, 0.13, 330, 1.2, 0.09], [0.1, 0.1, 620, 2, 0.05]],
    stone: () => [[0, 0.045, 1900, 1.4, 0.075], [0.055, 0.06, 1200, 1, 0.03]],
  };
  // loud: how much of it is heard. side: from -1, on the left, to 1.
  function footstep(ground, loud = 1, side = 0) {
    const now = context.currentTime + 0.01;
    let target = weather;
    if (side) { target = context.createStereoPanner(); target.pan.value = side; target.connect(weather); }
    for (const [at, long, pitch, sharp, level] of (STEPS[ground] ?? STEPS.grass)()) {
      const source = context.createBufferSource(), volume = gain(0), start = now + at;
      source.buffer = noise;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(level * loud, start + Math.min(0.02, long * 0.25));
      volume.gain.exponentialRampToValueAtTime(0.0008, start + long);
      source.connect(filter('bandpass', pitch * (0.85 + Math.random() * 0.3), sharp)).connect(volume).connect(target);
      source.start(start, Math.random() * 4);
      source.stop(start + long + 0.05);
    }
  }

  // The deep flutter of a campfire. level: from 0 to 1.
  let flutter = null;
  function burn(level) {
    if (!flutter && !level) return;
    if (!flutter) { flutter = layer(play(0.55, 1.3), filter('lowpass', 330), filter('highpass', 60)); flutter.lit = 0; }
    if (Math.abs(level - flutter.lit) < 0.02 && level) return;
    flutter.lit = level;
    flutter.gain.setTargetAtTime(level * 0.3, context.currentTime, 0.4);
  }

  function set(levels) {
    const now = context.currentTime;
    // Loudness rises faster than strength, so a breeze stays in the background.
    wind.gain.setTargetAtTime(levels.wind ** 1.5 * 0.95, now, FADE);
    hiss.gain.setTargetAtTime(levels.patter * 0.05, now, FADE);
    drops.gain.setTargetAtTime(levels.patter * 0.5, now, FADE);
    roar.gain.setTargetAtTime(levels.roar * 0.2, now, FADE);
    rumble.gain.setTargetAtTime(levels.rumble * 0.5, now, FADE);
    // Stronger wind also whistles higher.
    windTones.forEach((band, i) => band.frequency.setTargetAtTime([260, 480][i] * (1 + levels.wind * 0.7), now, FADE));
  }

  // distance runs from 0 (close) to 1 (far). Close thunder cracks and is loud. Far
  // thunder comes later, lower and softer, and rolls on for longer.
  function thunder(delay, distance) {
    const start = context.currentTime + delay;
    const near = 1 - distance;
    const loud = 0.35 + near * 0.75;
    if (near > 0.55) crack(start, (near - 0.55) * 2);
    const source = context.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.5 + Math.random() * 0.25;
    const tone = filter('lowpass', 420);
    tone.frequency.setValueAtTime(180 + near * 320, start);
    tone.frequency.exponentialRampToValueAtTime(70, start + 2.5);
    const volume = gain(0);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(4 * loud, start + 0.06 + distance * 0.5);
    // Loud, because the filter leaves only the deep part of the noise.
    // A few uneven rolls while it dies away.
    let at = start + 0.06 + distance * 0.5;
    for (const level of [1.6, 2.8, 1.1, 1.8, 0.9]) {
      at += (0.2 + Math.random() * 0.35) * (1 + distance);
      volume.gain.linearRampToValueAtTime(level * loud, at);
    }
    volume.gain.exponentialRampToValueAtTime(0.001, at + 2.2);
    source.loop = true;
    source.connect(tone).connect(volume).connect(weather);
    source.start(start, Math.random() * 0.5);
    source.stop(at + 2.3);
  }

  // The sharp edge of a strike close by.
  function crack(start, level) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const volume = gain(0);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.5 * level, start + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    source.connect(filter('bandpass', 1500, 0.4)).connect(volume).connect(weather);
    source.start(start, Math.random() * 3);
    source.stop(start + 0.4);
  }

  return {
    output: master,
    nature: weather,
    set,
    setWater,
    footstep, burn,
    thunder,
    setVolume: (value) => weather.gain.setTargetAtTime(value, context.currentTime, 0.05),
  };
}
