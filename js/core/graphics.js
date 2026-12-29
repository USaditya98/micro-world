// How finely everything is drawn: chosen in the settings, and kept in the browser.
const KEY = 'micro-world-graphics';
// Every choice, from the lightest to the finest.
export const CHOICES = {
  shadows: ['Off', 'Simple', 'Full'],
  detail: ['Low', 'Medium', 'High'],
  distance: ['Near', 'Medium', 'Far'],
  reflections: ['Off', 'Simple', 'Full'],
  effects: ['Few', 'Some', 'All'],
  sharpness: ['Soft', 'Medium', 'Sharp'],
  frames: ['30 a second', '60 a second', 'No limit'],
};
const all = (level) => ({ shadows: level, detail: level, distance: level, reflections: level, effects: level, sharpness: level, frames: 2 });
export const QUALITIES = { auto: all(2), low: all(0), medium: all(1), high: all(2) };
export const FRAMES = [30, 60, 0];

export function readGraphics(text) {
  let saved = null;
  try { saved = JSON.parse(text); } catch { /* The usual, at worst. */ }
  const quality = Object.hasOwn(QUALITIES, saved?.quality ?? '') || saved?.quality === 'custom' ? saved.quality : 'auto';
  const values = { ...(QUALITIES[quality] ?? QUALITIES.auto) };
  for (const part of quality === 'custom' ? Object.keys(CHOICES) : ['frames']) if (CHOICES[part][saved?.values?.[part]]) values[part] = saved.values[part];
  return { quality, values };
}

let now = readGraphics(null);
try { now = readGraphics(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ }
const keep = () => {
  graphics.version += 1;
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* it still holds until the page is closed */ }
};

export const graphics = {
  // Goes up with every change, for those that must do something about it.
  version: 0,
  get quality() { return now.quality; },
  get values() { return now.values; },
  // The limit on frames is a matter of its own, whatever the quality.
  choose(quality) { now = { quality, values: { ...QUALITIES[quality], frames: now.values.frames } }; keep(); },
  set(part, level) { now = { quality: part === 'frames' ? now.quality : 'custom', values: { ...now.values, [part]: level } }; keep(); },
};
