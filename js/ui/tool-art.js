// Small coloured pictures for the tools, drawn like the land itself: a piece of ground seen
// from the side and above, with something on it.
const svg = (inside, box = '0 0 64 46') => `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`;
const poly = (points, fill, more = '') => `<path d="M${points}Z" fill="${fill}"${more}/>`;
const block = (top, left = '#7a4e30', right = '#5e3a24') => poly('4 23L32 37V44L4 30', left) + poly('60 23L32 37V44L60 30', right) + poly('32 9L60 23L32 37L4 23', top);
const blade = (x, y, h, c = '#4f8f35') => poly(`${x - 1.6} ${y}L${x + 0.6} ${y - h}L${x + 1.8} ${y}`, c);
const bloom = (x, y, c) => `<path d="M${x} ${y}v9" stroke="#4b8a34" stroke-width="1.300"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 2.6}" rx="1.700" ry="2.700" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join('')}<circle cx="${x}" cy="${y}" r="1.500" fill="#f5c53d"/>`;
const stone = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${poly('0 14L3 4L11 0L20 5L23 14L12 18', '#8d8f8f') + poly('3 4L11 0L13 8L6 11', '#c2c4c2') + poly('11 0L20 5L13 8', '#a9abaa') + poly('13 8L20 5L23 14L12 18', '#74777a')}</g>`;
const arrow = (x, y, up) => `<path d="M${x} ${y}v-11M${x - 4} ${up ? y - 7 : y - 4}l4 ${up ? '-4.500' : '4.500'}l4 ${up ? '4.500' : '-4.500'}" stroke="currentColor" stroke-width="2.200" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

const sun = (x, y, r, hot) => `<g transform="translate(${x} ${y})">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M0 ${-r - 2.6}V${-r - 6}" stroke="${hot ? '#f0702c' : '#f6a821'}" stroke-width="2.400" stroke-linecap="round" transform="rotate(${a})"/>`).join('')}<circle r="${r}" fill="${hot ? '#f58a34' : '#fbc637'}"/><circle r="${r * 0.62}" cx="${-r * 0.16}" cy="${-r * 0.18}" fill="${hot ? '#fbb054' : '#ffdf76'}"/></g>`;
const cloud = (x, y, s, light = '#eef4f8', dark = '#b9c8d4') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M8 22a8 8 0 01-1-15.900A11 11 0 0128 5a8.500 8.500 0 015 17z" fill="${dark}"/><path d="M8 19a7 7 0 01-.500-12.600A11 11 0 0128 5a8 8 0 016 6c-1.500 4-5 8-9 8z" fill="${light}"/></g>`;
const drops = (spots, long, c = '#62b3ea') => spots.map(([x, y]) => `<path d="M${x} ${y}l${-long * 0.3} ${long}" stroke="${c}" stroke-width="2.200" stroke-linecap="round"/>`).join('');
const flake = (x, y, r) => `<g transform="translate(${x} ${y})" stroke="#e9f5fc" stroke-width="1.500" stroke-linecap="round">${[0, 60, 120].map((a) => `<path d="M0 ${-r}V${r}" transform="rotate(${a})"/>`).join('')}</g>`;
const gust = (d) => `<path d="${d}" stroke="#cfe3ea" stroke-width="2.600" fill="none" stroke-linecap="round"/>`;
const GREY = ['#aab6c1', '#7f8d9a'], DARK = ['#7c8894', '#566270'];
const cracked = poly('10 34L32 26L54 34L32 43', '#d79a55') + poly('10 34L32 43V46L10 37', '#9c6433') + poly('54 34L32 43V46L54 37', '#7f4f29') + '<path d="M20 31l8 4-3 5M38 28.500l-4 6 7 4M28 35l6-.5" stroke="#8a5528" stroke-width="1.300" fill="none"/>';

const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${poly('-1.500 0L-1.500 -7L1.500 -7L1.500 0', '#6d4a2c')}${poly('-7 -7L-5 -15L0 -20L5 -15L7 -7L0 -4', '#3f8f3d')}${poly('0 -20L5 -15L7 -7L0 -4', '#2f7431')}</g>`;
// A piece of land with a zone painted on it, and what comes of it.
const zone = (on, things) => svg(block('#7cb342') + poly('32 13L52 23L32 33L12 23', on, ' opacity="0.55"') + `<path d="M32 13L52 23L32 33L12 23Z" fill="none" stroke="${on}" stroke-width="2" stroke-dasharray="4 3"/>` + things);

export const TOOL_ART = {
  zone_wood: zone('#1f8a4c', tree(23, 24, 0.8) + tree(41, 24, 0.85) + tree(32, 30, 1)),
  zone_meadow: zone('#f2b731', blade(18, 25, 8) + blade(45, 25, 8) + bloom(25, 15, '#f3f0ea') + bloom(38, 14, '#ec6f9f') + bloom(32, 21, '#f0a03a')),
  zone_rest: zone('#4aa3e8', [[22, 24, 9], [28, 28, 11], [34, 22, 10], [40, 26, 11]].map(([x, y, h], i) => blade(x, y, h, i % 2 ? '#3f7d2c' : '#5fa63c')).join('')),
  pond: svg(block('#7cb342') + '<ellipse cx="32" cy="23" rx="19" ry="8.800" fill="#d9bd7c"/><ellipse cx="32" cy="23.500" rx="16" ry="7" fill="#3f9fce"/><path d="M23 22q5-2.500 9 0M31 26q5-2 9 0" stroke="#a9def2" stroke-width="1.500" fill="none"/>' + blade(13, 22, 10) + blade(16, 24, 13) + blade(48, 20, 13) + blade(51, 22, 9)),
  rock: svg(stone(18, 3, 1.55) + stone(6, 22, 1.05) + stone(38, 24, 1)),
  grass: svg(block('#7cb342') + [[14, 23, 9], [19, 27, 12], [24, 21, 11], [29, 30, 14], [33, 20, 10], [37, 28, 13], [43, 23, 11], [48, 25, 9], [31, 25, 10]].map(([x, y, h], i) => blade(x, y, h, i % 2 ? '#3f7d2c' : '#5fa63c')).join('')),
  flowers: svg(block('#7cb342') + blade(12, 24, 8) + blade(50, 24, 8) + bloom(19, 15, '#f3f0ea') + bloom(44, 14, '#7f8fe6') + bloom(31, 10, '#ec6f9f') + bloom(27, 23, '#f0a03a') + bloom(39, 23, '#e2574a')),
  raise: svg(poly('4 30L32 42V46L4 34', '#7a4e30') + poly('60 24L32 42V46L60 30', '#5e3a24') + poly('4 30L18 20L36 12L60 24L32 42', '#7cb342') + poly('18 20L36 12L40 24L24 30', '#93c653') + poly('36 12L60 24L40 24', '#68a138') + arrow(32, 14, true)),
  lower: svg(block('#7cb342') + poly('16 23L32 15L48 23L32 31', '#5e3a24') + poly('16 23L32 31L32 26', '#8a5a39') + poly('48 23L32 31L32 26', '#744a2d') + poly('24 23.500L32 19.500L40 23.500L32 27.500', '#5f9a37') + arrow(32, 16, false)),
  soil: svg(poly('5 36L17 22L30 12L42 19L58 36L34 43', '#5a3a26') + poly('17 22L30 12L31 26L18 33', '#7d5236') + poly('30 12L42 19L46 31L31 26', '#6b452d') + '<g fill="#3f281a"><circle cx="24" cy="33" r="1.700"/><circle cx="38" cy="35" r="2"/><circle cx="31" cy="20" r="1.400"/><circle cx="13" cy="34" r="1.500"/><circle cx="49" cy="33" r="1.500"/></g>'),
  sand: svg(poly('4 32L30 14L60 30L34 43', '#d9ac66') + poly('4 32L30 14L34 27L22 36', '#f3d596') + poly('30 14L60 30L34 27', '#e6bf7c') + '<path d="M16 33q8-5 16-3M40 34q6-4 12-3" stroke="#c08f4b" stroke-width="1.200" fill="none"/>'),
  small: svg('<circle cx="12" cy="8" r="2.600" fill="currentColor"/>', '0 0 24 16'),
  medium: svg('<circle cx="12" cy="8" r="4.600" fill="currentColor"/>', '0 0 24 16'),
  large: svg('<circle cx="12" cy="8" r="7" fill="currentColor"/>', '0 0 24 16'),
  // Weather
  natural: svg(sun(32, 10, 4.5) + poly('10 34L14 24L18 34', '#3f8d3c') + poly('11 29L14 20L17 29', '#5cb04b') + '<rect x="13" y="34" width="2" height="4" fill="#7a4e30"/>' + '<path d="M50 24c-6 1-8 6-6 12 6 0 9-5 6-12zM44 37l4-8" fill="#e2762c" stroke="#a84f1c" stroke-width="1"/>' + flake(32, 38, 5) + '<path d="M20 15a18 18 0 00-7 5M44 15a18 18 0 017 5M20 40a18 18 0 004 2M44 40a18 18 0 01-4 2" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.7"/>'),
  sunny: svg(sun(32, 23, 10)),
  cloudy: svg(cloud(24, 5, 1.05, '#dfe8ef', '#a9b9c6') + cloud(8, 14, 1.15)),
  fog: svg(cloud(14, 1, 1.05) + gust('M10 30h34M18 36.500h36M10 43h28')),
  windy: svg(gust('M6 18h30c8 0 8-11 1-11-4 0-6 3-5 6M6 26h44c9 0 9 12 1 12-4 0-6-3-5-6M10 34h22c6 0 6 9 0 9-3 0-4-2-4-4')),
  drizzle: svg(cloud(12, 2, 1.15) + drops([[24, 32], [34, 35], [44, 32]], 5)),
  rain: svg(cloud(12, 1, 1.15, ...GREY) + drops([[21, 31], [29, 34], [37, 31], [45, 34]], 8)),
  downpour: svg(cloud(12, 0, 1.15, ...DARK) + drops([[18, 29], [25, 32], [32, 29], [39, 32], [46, 29], [22, 37], [36, 37]], 9)),
  storm: svg(cloud(12, 0, 1.15, ...DARK) + drops([[19, 31], [46, 31]], 8) + poly('34 25L25 37H31L28 46L39 33H33L37 25', '#fbc02d')),
  hail: svg(cloud(12, 1, 1.15, ...DARK) + '<g fill="#e8f4fb" stroke="#9cc3da" stroke-width="1"><circle cx="21" cy="33" r="2.800"/><circle cx="31" cy="38" r="3.400"/><circle cx="41" cy="33" r="2.800"/><circle cx="24" cy="42" r="2.200"/><circle cx="46" cy="41" r="2.600"/></g>'),
  snow: svg(cloud(12, 1, 1.15) + flake(21, 35, 4.2) + flake(33, 39, 4.8) + flake(45, 34, 4.2)),
  blizzard: svg(cloud(12, -1, 1.05, ...GREY) + gust('M6 29h34M20 42h34') + flake(18, 36, 4) + flake(34, 35, 4.4) + flake(50, 34, 4)),
  heatwave: svg(sun(24, 20, 9, true) + '<rect x="46" y="4" width="8" height="28" rx="4" fill="#eef3f2"/><circle cx="50" cy="35" r="7" fill="#e2442f"/><path d="M50 34V11" stroke="#e2442f" stroke-width="3.600" stroke-linecap="round"/><path d="M8 40q4-4 8 0t8 0 8 0" stroke="#f0702c" stroke-width="2.200" fill="none" stroke-linecap="round"/>'),
  drought: svg(sun(45, 11, 6) + cracked),
};
