// Small coloured pictures for the maps of Blueprint Mode and their groups.
const svg = (inside) => `<svg viewBox="0 0 32 32" aria-hidden="true">${inside}</svg>`;
const shape = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const line = (d, colour, wide = 2) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${wide}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const drop = (x, y, s, fill) => shape(`M${x} ${y}c${-3 * s} ${4 * s} ${-5 * s} ${6.5 * s} ${-5 * s} ${9.5 * s}a${5 * s} ${5 * s} 0 0 0 ${10 * s} 0c0 ${-3 * s} ${-2 * s} ${-5.5 * s} ${-5 * s} ${-9.5 * s}z`, fill);
const rays = (x, y, r, long, colour) => [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M${x} ${y - r}v${-long}" stroke="${colour}" stroke-width="2.200" stroke-linecap="round" transform="rotate(${a} ${x} ${y})"/>`).join('');
const pine = (x, y, s, dark, light) => `<g transform="translate(${x} ${y}) scale(${s})">${shape('M-1.500 0h3v4h-3z', '#7a5233')}${shape('M0-18L6-9H3.500L8-3H4.500L9 1H-9L-4.500-3H-8L-3.500-9H-6z', dark)}${shape('M0-18L-6-9H-3.500L-8-3H-4.500L-9 1H0z', light)}</g>`;
const paw = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><path d="M0 0c-3.500 0-7 4-7 7 0 2.200 1.600 3 3.400 3 1.400 0 2.300-.7 3.600-.7s2.200.7 3.600.7c1.800 0 3.400-.8 3.400-3 0-3-3.500-7-7-7z"/><ellipse cx="-3.700" cy="-5.500" rx="2.500" ry="3.500"/><ellipse cx="3.700" cy="-5.500" rx="2.500" ry="3.500"/><ellipse cx="-8.300" cy="-.5" rx="2.200" ry="3"/><ellipse cx="8.300" cy="-.5" rx="2.200" ry="3"/></g>`;

const leaf = svg(shape('M28 4C14 3 4 9 5 20c.200 2 .8 3.700 1.500 5C18 28 28 20 28 4z', '#5fb04a') + shape('M28 4C22 12 14 18 6.500 25 18 28 28 20 28 4z', '#3f8d3c') + line('M4 29C9 20 16 13 23 9', '#d6ecb4', 1.6));
const flower = svg(line('M16 17v12', '#4b8a34', 2.4) + shape('M16 27c-1-4-4-5-7-5 0 3 3 5 7 5zM16 25c1-4 4-5 7-5 0 3-3 5-7 5z', '#5fb04a') + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<ellipse cx="16" cy="5.500" rx="2.500" ry="4" fill="#f3d9ae" transform="rotate(${a} 16 11)"/>`).join('') + dot(16, 11, 3.6, '#d9862f'));
const bee = svg('<g fill="#dcecf2" opacity=".95"><ellipse cx="9" cy="11" rx="6.500" ry="3.800" transform="rotate(20 9 11)"/><ellipse cx="23" cy="11" rx="6.500" ry="3.800" transform="rotate(-20 23 11)"/></g>' + '<ellipse cx="16" cy="19" rx="5.500" ry="8.500" fill="#f2b53a"/>' + shape('M11 16.500h10v2.600H11zM10.600 21.500h10.800l-1 2.600h-8.800z', '#4a3218') + dot(16, 9.5, 3.4, '#4a3218') + line('M14.500 6.500L12.500 3.500M17.500 6.500l2-3', '#4a3218', 1.4));
const rain = svg(shape('M9 18a6 6 0 01-.500-12A8.500 8.500 0 0124 7.500 5.500 5.500 0 0124 18z', '#b9cbd8') + shape('M9 15.500A5 5 0 018.500 6 8.500 8.500 0 0124 7.500c-3 5-8 8-15 8z', '#e6eff5') + line('M10 22l-1.500 4M16 22l-1.500 4M22 22l-1.500 4', '#5fb2e8', 2.2));

export const MAP_ART = {
  // The groups.
  flora: leaf, environment: rain,
  fauna: svg(paw(16, 15, 1.25, '#e8c08a')),
  ecosystem: svg(shape('M4 17h5.500v11H4z', '#e8a24a') + shape('M13 11h5.500v17H13z', '#f0c274') + shape('M22 4h5.500v24H22z', '#e8a24a') + line('M3 29.500h26', '#f3e2bd', 1.6)),
  title: svg(`<rect x="3.500" y="3.500" width="25" height="25" rx="4" fill="rgb(255 255 255 / .1)" stroke="#c5d8d3" stroke-width="1.800"/>` + line('M3.500 12h25M3.500 20h9M12 3.500v25M20 3.500V12', '#c5d8d3', 1.5) + line('M28.500 17c-5 0-8.500 4-8.500 11.500', '#c5d8d3', 1.5)),
  // The maps.
  grass: svg([['M14 29C14 18 11 10 7 5c1 8 1 15 4 24z', '#4f9a3c'], ['M18 29c0-11 3-19 7-24-1 8-1 15-4 24z', '#4f9a3c'], ['M13.500 29C13 17 15 9 16.500 3 18 9 19 17 18.500 29z', '#77bb4a'], ['M10 29C9 22 6 17 2.500 14.500 4 20 5 25 7 29zM22 29c1-7 4-12 7.500-14.500C28 20 27 25 25 29z', '#3f8436']].map(([d, c]) => shape(d, c)).join('')),
  flowers: flower,
  trees: svg(pine(11, 25, 1.15, '#2f7d43', '#4fa158') + shape('M21.500 21h3v8h-3z', '#7a5233') + shape('M23 9c4 0 7 3.500 7 7.500S27 24 23 24s-7-3.500-7-7.500S19 9 23 9z', '#6db04d')),
  forest: svg(shape('M16 28C6 21 3 16 3 11a7 7 0 0113-3.500A7 7 0 0129 11c0 5-3 10-13 17z', '#efc290') + line('M4.500 16h6l2.500-5 4 9 2.500-4h8', '#5b3a22', 2)),
  growth: svg(shape('M5 27c3-4 7-5 11-5s8 1 11 5z', '#7a4e30') + line('M16 24V12', '#5fa345', 2.4) + shape('M16 16C16 9 11 6 4 6c0 7 5 10 12 10z', '#6fb84d') + shape('M16 13c0-6 5-9 12-9 0 6-5 9-12 9z', '#4f9a3c')),
  pollination: bee,
  moisture: svg(shape('M3 22c4-3 9-4 13-4s9 1 13 4v7H3z', '#7a4e30') + shape('M3 22c4-3 9-4 13-4s9 1 13 4c-4 1.500-9 2-13 2s-9-.5-13-2z', '#9a6a42') + drop(16, 3, 1.25, '#4aa5e0') + drop(6.5, 9, 0.7, '#7fc4ee') + drop(25.5, 9, 0.7, '#7fc4ee')),
  sunlight: svg(rays(16, 16, 9.5, 3.5, '#f6a821') + dot(16, 16, 7, '#fbc637') + dot(14.8, 14.8, 4.2, '#fddb74')),
  water: svg(shape('M2 12c4-3 7-3 10 0s6 3 9 0 6-3 9 0v5c-3-3-6-3-9 0s-6 3-9 0-6-3-10 0z', '#7fc4ee') + shape('M2 20c4-3 7-3 10 0s6 3 9 0 6-3 9 0v6c-3-3-6-3-9 0s-6 3-9 0-6-3-10 0z', '#3f93d2')),
  soil: svg(shape('M3 10l13-5 13 5v14l-13 5-13-5z', '#5e3a24') + shape('M3 10l13-5 13 5-13 5z', '#8fbf57') + shape('M3 10l13 5v4L3 14z', '#a3713f') + shape('M29 10l-13 5v4l13-5z', '#8a5a33') + dot(9, 21, 1.4, '#c99a62') + dot(22, 22, 1.4, '#c99a62')),
  trails: svg(shape('M3 24c5-3 8-3 12-6s5-9 14-11v6c-6 2-7 7-12 10s-9 3-14 5z', '#c08a52') + shape('M3 26c5-2 9-2 14-5s6-8 12-10v2c-6 2-7 7-12 10s-9 3-14 5z', '#8d5f34') + paw(9, 10, 0.55, '#e8c08a') + paw(24, 24, 0.55, '#e8c08a')),
  groundwater: svg(shape('M3 8c4-2 9-3 13-3s9 1 13 3v5H3z', '#8fbf57') + shape('M3 12h26v7H3z', '#7a4e30') + shape('M3 18c4-2 6-2 9 0s6 2 9 0 5-2 8 0v10H3z', '#3f93d2') + shape('M3 23c4-2 6-2 9 0s6 2 9 0 5-2 8 0v5H3z', '#2a6fae') + dot(9, 15, 1.2, '#c99a62') + dot(20, 15, 1.2, '#c99a62') + line('M16 8v7M13.500 12.500l2.500 2.500 2.500-2.500', '#cfe9f7', 1.6)),
  erosion: svg(shape('M3 6h9c2 6 6 9 17 14v8H3z', '#7a4e30') + shape('M3 6h9l1.500 3H3z', '#8fbf57') + shape('M12 6c2 6 6 9 17 14v3C17 19 11 14 9.500 6z', '#c98f54') + line('M19 6l-1.500 4M24 8l-1.500 4M28 12l-1 3', '#5fb2e8') + dot(21, 25.5, 1.4, '#c99a62') + dot(25.5, 25, 1.7, '#c99a62')),
  temperature: svg('<rect x="11.500" y="2.500" width="9" height="19" rx="4.500" fill="#eef3f2"/>' + dot(16, 24, 6, '#eef3f2') + dot(16, 24, 4, '#e0503a') + line('M16 23V9', '#e0503a', 3) + line('M24 7h4M24 12h3M24 17h4', '#eef3f2', 1.6)),
  animals: svg(paw(11, 13, 0.85, '#e8c08a') + paw(23, 23, 0.6, '#c99a62')),
  food: svg(shape('M16 9c4-4 12-2 12 6 0 7-5 14-9 14-1.500 0-2-.7-3-.7s-1.500.7-3 .7c-4 0-9-7-9-14 0-8 8-10 12-6z', '#d9553c') + shape('M8 12c2-3 5-3 6-1-3 1-5 3-6 7-1.500-2-1-4.500 0-6z', '#f08a6c') + line('M16 9c0-3 1-5 3-6.500', '#7a5233', 2) + shape('M18 6c2-3 5-3.500 8-2.500-1 3-4.500 4-8 2.500z', '#6fb84d')),
  predators: svg(shape('M4 4l7 5h10l7-5-1 13-6 6-5 6-5-6-6-6z', '#8d8f94') + shape('M16 15l5 8-5 6-5-6z', '#e4e2dc') + shape('M4 4l7 5-6 8zM28 4l-7 5 6 8z', '#6a6d73') + dot(11, 15, 1.7, '#f6c445') + dot(21, 15, 1.7, '#f6c445') + shape('M14 25h4l-2 3z', '#33302e')),
  diversity: svg(`<circle cx="16" cy="16" r="12.500" fill="#3f93d2"/>` + shape('M8 7c3-1 6 0 7 2s-1 4-3 5-2 4-5 3-3-7 1-10zM19 13c3-1 7 0 8 3s-2 8-6 9-4-4-4-6 0-5 2-6z', '#6fb84d') + shape('M19 5c2 0 4 1 5 3-2 1-5 0-5-3z', '#6fb84d')),
  health: svg(shape('M16 28C6 21 3 16 3 11a7 7 0 0113-3.500A7 7 0 0129 11c0 5-3 10-13 17z', '#6fb84d') + shape('M14 10h4v4h4v4h-4v4h-4v-4h-4v-4h4z', '#f6fbef')),
};
