import { LESSONS } from '../data/tutorial.js';
import { setIcon } from './icons.js';
import { isTouch } from './touch.js';

const KEY = 'micro-world-tutorial';
// Seconds that the praise stays before the next step.
const PRAISE = 1.1;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const say = ({ text, touch }) => (isTouch ? touch ?? text.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : text);

// Leads through one lesson at a time, on a small card beside the game.
// state() tells how things are. onLesson(id) starts a lesson, onLeave goes back to the list,
// and onRest puts everything away when a lesson is over.
export function createTutorial({ root, ring, state, onLesson, onLeave, onRest }) {
  let finished = [];
  try { finished = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { /* Shown as new, at worst. */ }
  const done = new Set(Array.isArray(finished) ? finished : []);
  let lesson = null, at = 0, before = null, reading = false, praise = 0, over = false, last = 0;
  let shown = '', pointed = null;

  const title = el('h2');
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Leave the tutorial');
  close.addEventListener('click', () => onLeave());
  const bar = el('i');
  const text = el('p', { className: 'lesson-text' });
  text.setAttribute('role', 'status');
  const count = el('span', { className: 'lesson-count' });
  const all = el('button', { type: 'button', textContent: 'All lessons' });
  all.addEventListener('click', () => onLeave());
  const next = el('button', { type: 'button' });
  next.addEventListener('click', () => forward());
  root.append(el('div', { className: 'heading' }, title, close), el('div', { className: 'meter' }, bar), text, el('div', { className: 'lesson-foot' }, count, all, next));

  const following = () => LESSONS[LESSONS.indexOf(lesson) + 1];

  function begin(id) {
    lesson = LESSONS.find((one) => one.id === id);
    over = false;
    last = performance.now();
    root.hidden = false;
    document.body.classList.add('learning');
    enter(0);
  }

  function enter(index) {
    at = index;
    praise = 0;
    pointed = null;
    before = state();
    const step = lesson.steps[at];
    // Whatever is so already is only read.
    reading = !step.done || step.done(before, before);
    draw();
  }

  function forward() {
    if (over) {
      const then = following();
      return then ? onLesson(then.id) : onLeave();
    }
    if (at + 1 < lesson.steps.length) return enter(at + 1);
    over = true;
    done.add(lesson.id);
    try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch { /* Not essential. */ }
    onRest();
    draw();
    return undefined;
  }

  // The step that is shown: what it needs comes first.
  const current = (now) => {
    const step = lesson.steps[at];
    return step.needs && !step.needs.when(now) ? step.needs : step;
  };

  function draw(now = state()) {
    const step = over ? null : current(now), then = following();
    const words = over ? `Lesson finished. ${then ? `Next: ${then.name.toLowerCase()}.` : 'You have seen everything. Now build a world of your own!'}` : praise ? 'Well done!' : say(step);
    const walking = now.walking && !isTouch ? ' (Enter)' : '';
    const label = over ? (then ? 'Next lesson' : 'Finish') : `${reading && step === lesson.steps[at] ? 'Next' : 'Skip'}${walking}`;
    const key = `${lesson.id}${at}${over}${words}${label}`;
    if (key === shown) return;
    shown = key;
    title.textContent = `${LESSONS.indexOf(lesson) + 1}. ${lesson.name}`;
    text.textContent = words;
    text.classList.toggle('good', praise > 0 || over);
    bar.style.width = `${((over ? lesson.steps.length : at) / lesson.steps.length) * 100}%`;
    count.textContent = over ? '' : `Step ${at + 1} of ${lesson.steps.length}`;
    all.hidden = !over;
    next.textContent = label;
    next.classList.toggle('primary', over || label.startsWith('Next'));
  }

  // A frame around what the step is about, wherever that is on the screen now.
  function point(target) {
    const node = target && [...document.querySelectorAll(target)].find((one) => one.getClientRects().length);
    if (!node) { ring.hidden = true; pointed = null; return; }
    if (pointed !== node) {
      pointed = node;
      if (node.closest('#cards')) node.scrollIntoView({ block: 'nearest' });
    }
    const box = node.getBoundingClientRect();
    ring.hidden = false;
    Object.assign(ring.style, { left: `${box.left - 4}px`, top: `${box.top - 4}px`, width: `${box.width + 8}px`, height: `${box.height + 8}px` });
  }

  // Once per frame.
  function update(now) {
    if (!lesson) return;
    const passed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (over) { ring.hidden = true; return; }
    const facts = state(), step = lesson.steps[at];
    if (praise) {
      praise -= passed;
      if (praise <= 0) { praise = 0; forward(); }
      return;
    }
    if (!reading && step.done(facts, before)) {
      praise = PRAISE;
      ring.hidden = true;
      draw(facts);
      return;
    }
    // What was missing is back, so things are measured from here.
    if (step.needs && !step.needs.when(before) && step.needs.when(facts)) before = facts;
    draw(facts);
    point(current(facts).target);
  }

  function stop() {
    lesson = null;
    shown = '';
    root.hidden = true;
    ring.hidden = true;
    document.body.classList.remove('learning');
  }

  // The mouse belongs to the view on a walk, so Enter takes the place of the button.
  window.addEventListener('keydown', (event) => {
    if (!lesson || event.key !== 'Enter' || event.repeat || event.target.closest?.('button, input, select, summary') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    forward();
  });

  return {
    begin,
    stop,
    update,
    get on() { return lesson !== null; },
    lessons: () => LESSONS.map(({ id, name, about }) => ({ id, name, about, done: done.has(id) })),
  };
}
