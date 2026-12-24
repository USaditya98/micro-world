import { createMixer, levelsFor } from './mixer.js';
import { createMusic } from './music.js';

const KEYS = { weather: 'micro-world-muted', music: 'micro-world-music-muted' };

const stored = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Lasts until the page closes. */ } };

// Quiet music throughout, and weather while the simulation runs. Each can be
// muted by itself, and both choices are remembered.
export function createSound() {
  let context = null;
  let mixer = null;
  let music = null;
  let last = '';
  let running = false;
  const weatherMuted = stored(KEYS.weather) === 'yes';
  // One button used to mute everything, so that choice still counts for music.
  const muted = { weather: weatherMuted, music: (stored(KEYS.music) ?? (weatherMuted ? 'yes' : 'no')) === 'yes' };
  const silent = () => muted.weather && muted.music;

  // Browsers only allow sound after a click or key press, so this runs from one.
  function unlock() {
    if (silent()) return;
    try {
      if (!context) {
        context = new AudioContext();
        mixer = createMixer(context);
        music = createMusic(context, mixer.output);
        mixer.setVolume(muted.weather ? 0 : 1);
        music.setVolume(muted.music ? 0 : 1);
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
    toggle(kind) {
      muted[kind] = !muted[kind];
      store(KEYS[kind], muted[kind] ? 'yes' : 'no');
      // Written out as well, so a later weather change is not taken for music.
      if (kind === 'weather') store(KEYS.music, muted.music ? 'yes' : 'no');
      unlock();
      (kind === 'music' ? music : mixer)?.setVolume(muted[kind] ? 0 : 1);
    },
    update({ weather, clock }, isRunning) {
      running = isRunning;
      if (!mixer) return;
      if (!muted.music) music.playUntil(context.currentTime + 1.5, clock.hour < 6 || clock.hour >= 20);
      const levels = levelsFor(weather, running);
      const key = `${levels.wind},${levels.rain}`;
      if (key === last) return;
      last = key;
      mixer.set(levels);
    },
    // Thunder follows its flash, as it would from a distance.
    thunder() {
      if (mixer && running && !muted.weather) mixer.thunder(0.3 + Math.random() * 1.2);
    },
  };
}
