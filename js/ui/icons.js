// Line icons on a 24-unit grid. Solid ones are drawn filled.
const ICONS = {
  play: { solid: true, d: 'M8 5.5v13l10.5-6.5z' },
  pause: { solid: true, d: 'M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z' },
  edit: { d: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM13.5 7.5l3 3' },
  plus: { d: 'M12 5v14M5 12h14' },
  close: { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' },
  back: { d: 'M14.5 5.5L8 12l6.5 6.5' },
  paw: { solid: true, d: 'M12 12c-2.6 0-5.2 2.9-5.2 5.2 0 1.6 1.2 2.3 2.5 2.3 1.1 0 1.7-.5 2.7-.5s1.6.5 2.7.5c1.3 0 2.5-.7 2.5-2.3C17.2 14.900 14.600 12 12 12zM9 4.200a1.900 2.500 0 100 5 1.900 2.500 0 000-5zM15 4.200a1.900 2.500 0 100 5 1.900 2.500 0 000-5zM4.900 9a1.800 2.300 0 100 4.600A1.800 2.300 0 004.900 9zM19.100 9a1.800 2.300 0 100 4.600A1.800 2.300 0 0019.100 9z' },
  undo: { d: 'M8.5 5L4.5 9l4 4M5 9h8.5a5 5 0 010 10H9' },
  redo: { d: 'M15.5 5l4 4-4 4M19 9h-8.5a5 5 0 000 10H15' },
  sound: { d: 'M4.5 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9a4.2 4.2 0 010 6M18.5 6.5a7.8 7.8 0 010 11' },
  muted: { d: 'M4.5 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9.5l5 5M21 9.5l-5 5' },
  music: { d: 'M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM19 15.5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z' },
  musicOff: { d: 'M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM19 15.5a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM3.5 3.5l17 17' },
  save: { d: 'M5 5h11l3 3v11H5zM8.5 5v4.5h6V5M8 19v-5.5h8V19' },
  bin: { d: 'M5 7.5h14M9.5 7.5V5h5v2.5M7 7.5l.8 11.5h8.4L17 7.5M10.5 11v4.5M13.5 11v4.5' },
  home: { d: 'M4 11.5L12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5' },
  layers: { d: 'M12 4.5l8 4-8 4-8-4zM4 12.5l8 4 8-4M4 16.5l8 4 8-4' },
  chart: { d: 'M4.5 19.5h15M7 16v-5M12 16V6M17 16v-8' },
  walk: { d: 'M13 3.500a1.600 1.600 0 100 3.200 1.600 1.600 0 000-3.200zM12.500 9l-3 5 3.500 2.500.5 4.500M9.500 14L7 20.500M12.500 9l2.500 3 3 .5M12.500 9L9 10.500 8 13' },
  person: { d: 'M12 3.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4zM5.5 20c.4-4.200 3-6.500 6.500-6.500s6.100 2.300 6.500 6.500' },
  eye: { d: 'M2.800 12C5 8.200 8.200 6.200 12 6.200s7 2 9.200 5.800C19 15.800 15.800 17.800 12 17.800S5 15.800 2.800 12zM12 9.300a2.700 2.700 0 100 5.400 2.700 2.700 0 000-5.400z' },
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
