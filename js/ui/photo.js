import { setIcon } from './icons.js';
import { isTouch } from './touch.js';

// Photo Mode: everything but the land is put away, and the shutter saves what is seen.
export function createPhoto({ root, canvas, fileName, onToggle, onPlay }) {
  let on = false, wanted = false;
  const button = (icon, label, className, onClick) => {
    const node = Object.assign(document.createElement('button'), { type: 'button', className });
    setIcon(node, icon, label);
    node.addEventListener('click', onClick);
    return node;
  };
  const play = button('pause', 'Pause (Space)', '', () => onPlay());
  const shutter = button('camera', isTouch ? 'Take a picture' : 'Take a picture (Enter)', 'shutter', () => { wanted = true; });
  const leave = button('close', isTouch ? 'Leave Photo Mode' : 'Leave Photo Mode (Esc)', '', () => toggle(false));
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  const flash = Object.assign(document.createElement('i'), { className: 'flash' });
  root.append(flash, message, play, shutter, leave);

  function toggle(next = !on) {
    if (next === on) return;
    on = next;
    wanted = false;
    root.hidden = !on;
    document.body.classList.toggle('photo', on);
    message.textContent = isTouch ? 'Frame your picture, then tap the camera' : 'Frame your picture, then press Enter';
    onToggle(on);
  }

  // A picture has to be taken right after it is drawn, before the browser clears it.
  function drawn() {
    if (!wanted) return;
    wanted = false;
    canvas.toBlob((blob) => {
      if (!blob) { message.textContent = 'The picture could not be saved'; return; }
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileName() });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      message.textContent = 'Picture saved to your downloads';
      flash.classList.remove('go');
      void flash.offsetWidth;
      flash.classList.add('go');
    }, 'image/png');
  }

  window.addEventListener('keydown', (event) => {
    if (!on || event.repeat) return;
    if (event.key === 'Escape') {
      event.stopImmediatePropagation();
      toggle(false);
    } else if (event.key === 'Enter' && !event.target.closest?.('button')) wanted = true;
  });

  return {
    toggle,
    drawn,
    showPlay(running) { setIcon(play, running ? 'pause' : 'play', running ? 'Pause (Space)' : 'Play (Space)'); },
    get on() { return on; },
  };
}
