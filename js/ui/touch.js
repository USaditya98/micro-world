// Phones and tablets, where fingers take the place of a mouse.
export const isTouch = window.matchMedia('(pointer: coarse)').matches;
export const wording = (text) => (isTouch ? text.replace(/^Click /, 'Tap ') : text);
