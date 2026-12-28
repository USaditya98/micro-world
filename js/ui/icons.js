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
  access: { d: 'M12 3.200a1.700 1.700 0 100 3.400 1.700 1.700 0 000-3.400zM4.500 8.800l5 1.200v4L7.800 20.500M19.500 8.800l-5 1.200v4l1.700 6.500M9.500 10h5M9.500 14h5' },
  resume: { d: 'M5 6v12l8.500-6zM17.500 6v12' },
  sprig: { d: 'M12 20v-9M12 13c0-4-2.500-6.500-7-6.500 0 4.500 2.500 6.500 7 6.500zM12 11c0-3.500 2.300-6 7-6 0 4.300-2.500 6-7 6z' },
  book: { d: 'M12 7c-2-1.600-4.500-2-8-2v12.500c3.500 0 6 .4 8 2 2-1.600 4.500-2 8-2V5c-3.500 0-6 .4-8 2zM12 7v12.500' },
  gear: { d: 'M12 8.800a3.200 3.200 0 100 6.400 3.200 3.200 0 000-6.400zM12 3.500v2.600M12 17.900v2.600M3.500 12h2.600M17.900 12h2.600M6 6l1.800 1.800M16.200 16.200L18 18M6 18l1.800-1.800M16.200 7.800L18 6' },
  clock: { d: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 7.500V12l3 2' },
  bulb: { d: 'M9.500 17.500h5M10.500 20h3M9.500 17.500c0-2-3-3.300-3-7a5.500 5.500 0 0111 0c0 3.700-3 5-3 7' },
  wide: { d: 'M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15' },
  tools: { d: 'M5 19L15.500 8.500M13 6l5 5M12.500 6.500L16 3.500l4.500 4.500-3 3.500M19 19l-5-5M8.500 9.500L4.500 5.500' },
  leaf: { solid: true, d: 'M20 4C10 3.500 4 8 4.500 15.500c0 1 .2 1.900.5 2.700L3.500 20l1.200 1.200L6.500 19.300C14.500 21.500 20.500 16 20 4zM7.500 17c2-4.500 5-7.300 9-9.500-3 3-5.500 6-7.700 9.700z' },
  peaks: { solid: true, d: 'M2.500 19L9 7l3.700 6.500L15 10l6.500 9zM8 11.500l1-1.800 1.100 1.900-1 .9z' },
  cloud: { solid: true, d: 'M7 18.500a4.500 4.500 0 01-.5-9A6 6 0 0118 10.800a3.900 3.900 0 01-.5 7.700z' },
  scroll: { d: 'M7 4.500h10.500a2 2 0 012 2V9H16M7 4.500a2 2 0 00-2 2V17M7 4.500h7a2 2 0 012 2V17.500a2 2 0 01-2 2H5a2 2 0 01-2-2V17h9v.500a2 2 0 002 2M8 9h5M8 12.500h5' },
  rotate: { d: 'M19 12a7 7 0 11-2.300-5.200M17.500 3v4h-4' },
  globe: { d: 'M12 4a8 8 0 100 16 8 8 0 000-16zM4 12h16M12 4c-5 5-5 11 0 16M12 4c5 5 5 11 0 16' },
  search: { d: 'M10.500 4.500a6 6 0 100 12 6 6 0 000-12zM15 15l5 5' },
  drop: { solid: true, d: 'M12 3c3.500 4.500 6 7.700 6 11a6 6 0 01-12 0c0-3.300 2.500-6.500 6-11zM9 13.500c-.2 2 1 3.500 2.800 3.800-1.300-1-2-2.200-1.900-3.800z' },
  arrows: { d: 'M5 5l14 14M19 5L5 19M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4' },
  camera: { d: 'M4.500 8h3.200l1.500-2.500h5.600L16.300 8h3.200v10.500h-15zM12 10a3.200 3.200 0 100 6.400 3.200 3.200 0 000-6.400z' },
  heart: { solid: true, d: 'M12 20C6 15.500 3 12.500 3 9a4.700 4.700 0 019-2 4.700 4.700 0 019 2c0 3.500-3 6.500-9 11z' },
  coin: { d: 'M12 4a8 8 0 100 16 8 8 0 000-16zM9 14.500c0-4 2-6 6-6 0 4-2 6-6 6zM9 14.500l3-3' },
  menu: { d: 'M5 7h14M5 12h14M5 17h14' },
  follow: { d: 'M12 6.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21' },
};

// Coloured pictures for the ways to play.
const LEAF = 'M0 0C-1-9-8-13-17-13-17-4-10 1 0 0Z';
export const PICTURES = {
  levels: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 39c3-7 9-9 17-9s14 2 17 9c-9 4-25 4-34 0Z" fill="#6b4229"/><path d="M13 34c4-3 18-3 22 0-6 2-16 2-22 0Z" fill="#8a5a39"/><path d="M24 33V19" stroke="#3f7d2f" stroke-width="2.600" stroke-linecap="round"/><path d="${LEAF}" transform="translate(24 23)" fill="#4f9a3a"/><path d="${LEAF}" transform="translate(24 20) scale(-1 1)" fill="#69b548"/></svg>`,
  free: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M22 42c0-9 .5-15 2-21" stroke="#58a845" stroke-width="2.800" stroke-linecap="round" fill="none"/><path d="${LEAF}" transform="translate(23 27) scale(1.100)" fill="#59b04a"/><path d="${LEAF}" transform="translate(24 22) scale(-1.200 1.200)" fill="#8ad05f"/></svg>`,
  globe: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="#3f93b5"/><path d="M10 13c5-6 12-8 17-6 1 4-3 5-5 7s1 5-3 7-3 5-7 3-6-5-6-6 2-3 4-5ZM30 20c4-3 8-2 11 0 2 8-1 14-6 18-4-1-3-6-5-8s-4-7 0-10ZM15 29c4-1 8 2 7 5s-3 5-4 7c-5-2-8-6-10-10 2-1 4-2 7-2Z" fill="#6fbf6a"/><path d="M24 6a18 18 0 010 36 22 22 0 000-36Z" fill="#0b2d3a" opacity=".16"/></svg>`,
};

// An icon to stand in front of a name.
export function drawIcon(name) {
  const node = document.createElement('i');
  node.className = 'mark';
  const { d, solid } = ICONS[name] ?? {};
  node.dataset.icon = name;
  node.innerHTML = PICTURES[name] ?? `<svg viewBox="0 0 24 24" aria-hidden="true" class="${solid ? 'solid' : ''}"><path d="${d}"/></svg>`;
  return node;
}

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
