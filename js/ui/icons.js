// Line icons on a 24-unit grid. Solid ones are drawn filled.
const ICONS = {
  play: { solid: true, d: 'M8 5.5v13l10.5-6.5z' },
  pause: { solid: true, d: 'M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z' },
  edit: { d: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM13.5 7.5l3 3' },
  plus: { d: 'M12 5v14M5 12h14' },
  close: { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' },
  undo: { d: 'M8.5 5L4.5 9l4 4M5 9h8.5a5 5 0 010 10H9' },
  redo: { d: 'M15.5 5l4 4-4 4M19 9h-8.5a5 5 0 000 10H15' },
  follow: { d: 'M12 6.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21' },
};

// Gives a button an icon, with its name as tooltip and accessible label.
export function setIcon(button, icon, label) {
  if (button.dataset.icon !== icon) {
    const { d, solid } = ICONS[icon];
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="${solid ? 'solid' : ''}"><path d="${d}"/></svg>`;
    button.dataset.icon = icon;
    button.classList.add('icon');
  }
  button.title = label;
  button.setAttribute('aria-label', label);
}
