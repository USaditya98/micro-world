import { WEATHER } from '../data/climate.js';
import { isSnowing } from '../simulation/weather.js';

const FADE = 0.7;

// How loud each sound should be, from 0 to 1. Snow falls silently.
export function levelsFor(weather, running) {
  if (!running) return { wind: 0, rain: 0 };
  const falling = { rain: 0.5, storm: 1 }[weather.type] ?? 0;
  return { wind: WEATHER[weather.type].wind, rain: isSnowing(weather) ? 0 : falling };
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

  const rain = gain(0);
  rain.connect(weather);
  play(1, 0.9).connect(filter('highpass', 1100)).connect(filter('lowpass', 6500)).connect(gain(0.5)).connect(rain);
  play(0.6, 2.3).connect(filter('bandpass', 500, 0.5)).connect(gain(0.35)).connect(rain);

  function set(levels) {
    const now = context.currentTime;
    // Loudness rises faster than strength, so a breeze stays in the background.
    wind.gain.setTargetAtTime(levels.wind ** 1.5 * 0.95, now, FADE);
    rain.gain.setTargetAtTime(levels.rain * 0.2, now, FADE);
    // Stronger wind also whistles higher.
    windTones.forEach((band, i) => band.frequency.setTargetAtTime([260, 480][i] * (1 + levels.wind * 0.7), now, FADE));
  }

  function thunder(delay) {
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.5 + Math.random() * 0.25;
    const tone = filter('lowpass', 420);
    tone.frequency.setValueAtTime(420, start);
    tone.frequency.exponentialRampToValueAtTime(70, start + 2.5);
    const volume = gain(0);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(4, start + 0.06);
    // Loud, because the filter leaves only the deep part of the noise.
    // A few uneven rolls while it dies away.
    let at = start + 0.06;
    for (const level of [1.6, 2.8, 1.1, 1.8]) {
      at += 0.2 + Math.random() * 0.35;
      volume.gain.linearRampToValueAtTime(level, at);
    }
    volume.gain.exponentialRampToValueAtTime(0.001, at + 2.2);
    source.connect(tone).connect(volume).connect(weather);
    source.start(start, Math.random() * 0.5);
    source.stop(at + 2.3);
  }

  return {
    output: master,
    set,
    thunder,
    setVolume: (value) => weather.gain.setTargetAtTime(value, context.currentTime, 0.05),
  };
}
