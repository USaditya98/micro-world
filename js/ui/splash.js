import { calm } from '../core/calm.js';
import { createSplash } from '../rendering/diorama.js';
import { setIcon } from './icons.js';
import { isTouch } from './touch.js';

// A spray of leaves for each end of the title.
const LEAF = 'M0 0C7-13 24-17 41-9 31 5 14 9 0 0Z';
const SPRAY = [[-62, 0.95, '#3f7a35'], [-28, 1.2, '#4f9440'], [6, 1.3, '#62a84a'], [38, 1.1, '#3a7031'], [68, 0.85, '#578f3b']];
const leaves = (side) => `<svg class="spray ${side}" viewBox="-10 -58 74 116" aria-hidden="true">
  <g fill="none" stroke="#c99a4c" stroke-width="2.200" stroke-linecap="round"><path d="M0 0Q18-30 26-50M0 0Q30-18 46-34"/></g>
  <g fill="#dcae5a"><ellipse cx="27" cy="-51" rx="3.400" ry="6"/><ellipse cx="18" cy="-41" rx="3" ry="5.500" transform="rotate(-40 18 -41)"/><ellipse cx="29" cy="-39" rx="3" ry="5.500" transform="rotate(45 29 -39)"/><ellipse cx="48" cy="-36" rx="3.200" ry="6" transform="rotate(50 48 -36)"/></g>
  ${SPRAY.map(([turn, size, fill]) => `<g transform="rotate(${turn}) scale(${size})"><path d="${LEAF}" fill="${fill}"/><path d="M0 0C14-8 28-11 41-9 31 5 14 9 0 0Z" fill="#fff" opacity=".12"/><path d="M2-.5Q20-7 38-8.500" fill="none" stroke="#1f4a24" stroke-opacity=".45" stroke-width="1.200"/></g>`).join('')}
</svg>`;

// The first screen: an island in the sky. Any key, click or tap goes on to the menu, which
// also lets the browser play sound. onLeave(page) opens the menu, or its settings.
export function openSplash({ root, sound, onLeave }) {
  const node = document.createElement('div');
  node.className = 'splash';
  node.innerHTML = `<div class="splash-rays" aria-hidden="true"></div><canvas aria-hidden="true"></canvas><div class="splash-mist" aria-hidden="true"></div>
    <h1 class="splash-title">${leaves('left')}<span>MICRO WORLD</span>${leaves('right')}</h1>
    <button type="button" class="begin">${isTouch ? 'Tap to start' : 'Press any key / click to start'}</button>
    <div class="splash-tools"><button type="button"></button><button type="button"></button></div>`;
  root.append(node);
  const [soundButton, access] = node.querySelectorAll('.splash-tools button');
  const showSound = () => {
    const off = sound.isMuted('music') && sound.isMuted('weather');
    setIcon(soundButton, off ? 'muted' : 'sound', off ? 'Turn sound on' : 'Turn sound off');
  };
  showSound();
  setIcon(access, 'access', 'Settings for sound, movement and tips');
  let picture = null;
  // The game itself still works where a second 3D picture cannot be made.
  try { picture = createSplash(node.querySelector('canvas'), calm); } catch (error) { console.error('The island could not be drawn', error); }

  let left = false;
  function leave(page) {
    if (left) return;
    left = true;
    window.removeEventListener('keydown', onKey, true);
    node.classList.add('leaving');
    onLeave(page);
    setTimeout(() => { picture?.dispose(); node.remove(); }, calm.matches ? 0 : 700);
  }
  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || /^(Tab|Shift|Control|Alt|Meta|CapsLock|F\d+)$/.test(event.key)) return;
    if (event.target.closest?.('.splash-tools') && ['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    leave('home');
  }
  window.addEventListener('keydown', onKey, true);
  node.addEventListener('click', () => leave('home'));
  soundButton.parentNode.addEventListener('click', (event) => event.stopPropagation());
  soundButton.addEventListener('click', () => { sound.toggleAll(); showSound(); });
  access.addEventListener('click', () => leave('settings'));
  node.querySelector('.begin').focus({ preventScroll: true, focusVisible: false });
}
