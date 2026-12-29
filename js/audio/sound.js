import { createForest } from './forest.js';
import { createMixer, levelsFor } from './mixer.js';
import { createMusic } from './music.js';

const KEYS = { weather: 'micro-world-muted', music: 'micro-world-music-muted' };
const VOLUME_KEYS = { weather: 'micro-world-volume', music: 'micro-world-music-volume' };
// Volumes run from 0 to 100. At this one, sounds play as they were mixed.
const NORMAL_VOLUME = 70;

const stored = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Lasts until the page closes. */ } };

// Quiet music throughout, and nature sounds while the simulation runs. Each can be
// muted by itself, and both choices are remembered.
export function createSound() {
  let context = null;
  let mixer = null;
  let music = null;
  let forest = null;
  let last = '';
  let running = false;
  const weatherMuted = stored(KEYS.weather) === 'yes';
  // One button used to mute everything, so that choice still counts for music.
  const muted = { weather: weatherMuted, music: (stored(KEYS.music) ?? (weatherMuted ? 'yes' : 'no')) === 'yes' };
  const volumes = Object.fromEntries(Object.entries(VOLUME_KEYS).map(([kind, key]) => {
    const saved = stored(key);
    const value = Number(saved);
    return [kind, saved !== null && value >= 0 && value <= 100 ? value : NORMAL_VOLUME];
  }));
  // Ears hear loudness unevenly, so the slider follows a curve.
  const loudness = (kind) => (muted[kind] ? 0 : (volumes[kind] / NORMAL_VOLUME) ** 1.6);
  const applyVolume = (kind) => (kind === 'music' ? music : mixer)?.setVolume(loudness(kind));
  const silent = () => muted.weather && muted.music;

  // Browsers only allow sound after a click or key press, so this runs from one.
  function unlock(asked) {
    if (silent() && asked !== true) return;
    try {
      if (!context) {
        context = new AudioContext();
        mixer = createMixer(context);
        music = createMusic(context, mixer.output);
        forest = createForest(context, mixer.nature, mixer.footstep, mixer.burn);
        applyVolume('weather');
        applyVolume('music');
      }
      if (!document.hidden) context.resume().catch(() => {});
    } catch (error) {
      console.error('Sound unavailable', error);
      context = null;
    }
  }

  // The music starts with the first click or key press, whatever it is for.
  for (const type of ['click', 'keydown']) window.addEventListener(type, unlock);

  // A hidden tab stops simulating, so it goes quiet as well.
  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    if (document.hidden) context.suspend();
    else if (!silent()) context.resume();
  });

  return {
    isMuted: (kind) => muted[kind],
    volume: (kind) => volumes[kind],
    get isPlaying() { return context?.state === 'running'; },
    // Moving a slider also turns that sound back on.
    setVolume(kind, value) {
      volumes[kind] = value;
      store(VOLUME_KEYS[kind], String(value));
      if (muted[kind]) this.toggle(kind);
      else applyVolume(kind);
    },
    toggle(kind) {
      muted[kind] = !muted[kind];
      store(KEYS[kind], muted[kind] ? 'yes' : 'no');
      // Written out as well, so a later weather change is not taken for music.
      if (kind === 'weather') store(KEYS.music, muted.music ? 'yes' : 'no');
      unlock();
      applyVolume(kind);
    },
    // Everything off, or everything on again.
    toggleAll() {
      const quiet = muted.music && muted.weather;
      for (const kind of ['weather', 'music']) if (muted[kind] === quiet) this.toggle(kind);
    },
    // around: what someone walking in the forest hears, or null from above.
    update({ weather, clock }, isRunning, around = null) {
      running = isRunning;
      if (!mixer) return;
      const night = clock.hour < 6 || clock.hour >= 20;
      if (!muted.music) music.playUntil(context.currentTime + 1.5, night);
      if (!muted.weather && running) {
        // Birds sing on through a drizzle, and fall silent in real rain.
        const wet = weather.rain > 0.3;
        forest.playUntil(context.currentTime + 0.6, { night, wet, warm: weather.temperature > 6 });
        if (around) forest.near(around, night);
        else forest.buzz(null);
      }
      // No fire burns on when the walk ends, or while the world stands still.
      if (!around?.fire || !running || muted.weather) mixer.burn(0);
      forest.engine(around?.engine && running && !muted.weather ? around.engine : null);
      mixer.setWater(around && running ? Math.max(0, 1 - around.water / 9) ** 1.6 : 0);
      const levels = levelsFor(weather, running);
      const key = `${levels.wind},${levels.rain},${levels.rumble > 0}`;
      if (key === last) return;
      last = key;
      mixer.set(levels);
    },
    // Plays an animal's call because someone asked to hear it, even with nature sounds off.
    // Returns how many seconds it lasts, or 0 if there is no sound.
    call(notes) {
      unlock(true);
      return context ? forest.call(notes, mixer.output) : 0;
    },
    // Thunder follows its flash, later the further away it struck.
    thunder(distance) {
      if (mixer && running && !muted.weather) mixer.thunder(0.25 + distance * 4.5, distance);
    },
  };
}
