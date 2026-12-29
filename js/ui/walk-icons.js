// Tan pictures for the forest walk, on a 32-unit grid.
const svg = (inside) => `<svg viewBox="0 0 32 32" aria-hidden="true">${inside}</svg>`;
const fill = (d) => `<path d="${d}" fill="currentColor"/>`;
const line = (d, wide = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${wide}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;

const leaf = (x, y, turn, s = 1) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" d="M0 0C-4-3-4-8 0-12 4-8 4-3 0 0z" fill="currentColor"/>`;
export const WALK_ICONS = {
  sprig: svg(line('M16 30V8', 1.6) + leaf(16, 13, 0, 0.95) + leaf(16, 18, -48) + leaf(16, 18, 48) + leaf(16, 24, -62, 1.05) + leaf(16, 24, 62, 1.05)),
  hiker: svg(dot(17, 4.6, 3.1) + fill('M12.500 9.500c-3 .5-5 3-5 7 0 1.200.8 1.800 1.800 1.800h2.200z') + fill('M13.500 9h4.600c1 0 1.700.5 2.200 1.400l1.900 3.600 2.600 1.200-.8 2-3.600-1.400-1.700-2.300-.8 4.300 2.600 4 .9 8h-2.900l-.9-6.800-4.200-4.500-1.300 5-3.300 6.600-2.600-1.300 3-6z') + line('M25 13.500V30', 1.500)),
  walker: svg(dot(17.500, 4.600, 3.100) + fill('M13 9.200h4.600c1 0 1.800.5 2.300 1.400l1.900 3.500 2.700 1.300-.9 2-3.600-1.500-1.500-2-.8 4 2.700 4.100.9 8h-3l-.8-6.800-4.100-4.600-1.300 5.200-3.400 6.500-2.600-1.300 3-6 1.200-8.200-1.900 1.200-.8 4-2.200-.4.900-5.300z')),
  jeep: svg(fill('M4 12h9.500l2-6.500h1.800l-1.600 6.500h2.300l1 3.500 9 1.200c1 .2 1.500.8 1.500 1.800v4.500h-2.300a4 4 0 00-7.900 0h-6.600a4 4 0 00-7.900 0H3V13a1 1 0 011-1z') + '<circle cx="8.800" cy="23.500" r="3" fill="currentColor"/><circle cx="23.300" cy="23.500" r="3" fill="currentColor"/>'),
  canoe: svg(fill('M2.500 14.500c4 1.800 8.500 2.500 13.500 2.500s9.500-.7 13.500-2.500c-.8 5-3.800 8-8.500 8H11c-4.700 0-7.700-3-8.500-8z') + line('M23.500 4.500L12.500 20', 2) + fill('M13.800 18.200l2 1.500-4.300 6.800c-1.800.6-3.400-.6-3.300-2.400z') + line('M4 27.500c2-1.200 4-1.200 6 0s4 1.200 6 0 4-1.200 6 0 4 1.200 6 0', 1.600)),
  tent: svg(fill('M16 5.500L3 26h8.800L16 14.500 20.200 26H29z') + line('M16 5.500L14.500 3M16 5.500L17.500 3', 1.800) + line('M1.500 27.500h29', 1.800)),
  stop: svg(fill('M10.500 3h11L29 10.500v11L21.500 29h-11L3 21.500v-11z') + '<path d="M12.500 10.500v11M19.500 10.500v11" stroke="#17302a" stroke-width="3" stroke-linecap="round"/>'),
  eye: svg(fill('M16 7.500c6.500 0 11 5 13 8.500-2 3.500-6.500 8.500-13 8.500S5 19.500 3 16c2-3.500 6.500-8.500 13-8.500z') + '<circle cx="16" cy="16" r="5" fill="#17302a"/><circle cx="16" cy="16" r="2" fill="currentColor"/>'),
  boot: svg(fill('M6 4h10.500l.5 10c1.500 2.500 4.500 3.500 7.500 4.500 2.500.8 3.500 2.500 3.500 5H6c.8-3 1-6 .8-10z') + fill('M5.500 25H28v3H5.500z') + `<path d="M12 8h4.500M12.300 11.500h4.500M13 15h4.500" stroke="#17302a" stroke-width="1.500" stroke-linecap="round"/>`),
  binoculars: svg(fill('M7 7h5.500l1 3h5l1-3H25l4 13H3z') + `<g stroke="#17302a" stroke-width="1.600">${'<circle cx="9" cy="21" r="6.500" fill="currentColor"/><circle cx="23" cy="21" r="6.500" fill="currentColor"/>'}</g><circle cx="9" cy="21" r="3" fill="#17302a"/><circle cx="23" cy="21" r="3" fill="#17302a"/>`),
  camera: svg(fill('M4 9h6l2-3.500h8L22 9h6a1.500 1.500 0 011.500 1.500v14A1.500 1.500 0 0128 26H4a1.500 1.500 0 01-1.500-1.500v-14A1.500 1.500 0 014 9z') + '<circle cx="16" cy="17" r="6" fill="#17302a"/><circle cx="16" cy="17" r="3.600" fill="currentColor"/>'),
  speaker: svg(fill('M3 12h5.500L16 6v20l-7.500-6H3z') + line('M20 12.500a5 5 0 010 7M23.500 9.500a9.500 9.500 0 010 13', 2.200)),
  map: svg(fill('M3 7l8-3v21l-8 3zM12.500 4l7 3v21l-7-3zM21 7l8-3v21l-8 3z') + '<path d="M5.500 14.500l2-1.500 1.500 2M15 12v4M17.500 15v4M24 12l2.500 2.500M26.500 12L24 14.500" stroke="#17302a" stroke-width="1.400" fill="none"/>'),
  journal: svg(fill('M8 3.500h17A1.500 1.500 0 0126.500 5v22a1.500 1.500 0 01-1.500 1.500H8A2.500 2.500 0 015.500 26V6A2.500 2.500 0 018 3.500z') + '<path d="M9.500 4v20.500M12.500 9.500H23M12.500 13.500H20M7 25.500h19" stroke="#17302a" stroke-width="1.700" fill="none"/>'),
  door: svg(fill('M7 5l11-2.500v27L7 27z') + fill('M20 5h5v22h-5v-2.200h2.700V7.200H20z') + '<circle cx="15" cy="16.500" r="1.400" fill="#17302a"/>'),
  wind: svg(line('M3 12h16c5 0 5-7 .5-7-2.400 0-3.600 1.600-3.200 3.500M3 17h22c5 0 5 7 .5 7-2.200 0-3.400-1.500-3.200-3.200M3 22h11c4 0 4 5.500.3 5.500-1.700 0-2.600-1-2.600-2.200', 1.900)),
  waves: svg(line('M3 14v4M7.300 10.500v11M11.600 13v6M16 6v20M20.300 11v10M24.600 8.500v15M29 13.500v5', 2.200)),
  antlers: svg(fill('M11.500 17c0-1.500 2-2.500 4.500-2.500s4.500 1 4.500 2.500c1.500-.2 3-.8 4-1.700-.2 2.500-1.800 4-4 4.200L18.700 28c-.4 1.500-1.300 2.200-2.700 2.200s-2.300-.7-2.700-2.200l-1.800-8.500c-2.200-.2-3.800-1.700-4-4.200 1 .9 2.500 1.500 4 1.700z') + line('M13.500 14.500c-1-3-6.500-2-7.500-6.500L5.500 3M6.200 8.500L2.500 6M9 11.500L9.700 5M18.500 14.500c1-3 6.500-2 7.500-6.500l.5-5M25.800 8.500L29.500 6M23 11.500L22.300 5', 1.700)),
  prints: svg('<g fill="currentColor"><path d="M13 5c2.500 2 2 6 0 8.500C10.500 12 10.500 7.500 13 5zM19 5c-2.500 2-2 6 0 8.500C21.500 12 21.500 7.500 19 5zM13 18c2.500 2 2 6 0 8.500-2.500-1.500-2.500-6 0-8.500zM19 18c-2.500 2-2 6 0 8.500 2.500-1.500 2.500-6 0-8.500z"/></g>'),
};
export function walkIcon(name) {
  const node = document.createElement('i');
  node.className = 'wi';
  node.innerHTML = WALK_ICONS[name];
  return node;
}
