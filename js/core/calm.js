// Whether things on the screen should keep still: chosen in the settings, or asked for by
// the device itself.
const KEY = 'micro-world-calm';
const device = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let chosen = null;
try { chosen = localStorage.getItem(KEY); } catch { /* storage may be blocked */ }

const mark = () => globalThis.document?.body?.classList.toggle('calm', calm.matches);
export const calm = {
  get matches() { return chosen ? chosen === 'on' : Boolean(device?.matches); },
  toggle() {
    chosen = calm.matches ? 'off' : 'on';
    try { localStorage.setItem(KEY, chosen); } catch { /* it still holds until the page is closed */ }
    mark();
  },
};
device?.addEventListener('change', mark);
mark();
