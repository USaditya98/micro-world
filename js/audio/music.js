// Calm music that never repeats exactly: long, warm chords that melt into each
// other, and now and then a soft note above them, all in a large, gentle space.
const BAR = 16;
const BEATS = 8;
const BEAT = BAR / BEATS;
// Open chords with no tense notes, so there is nothing that needs resolving.
const CHORDS = [
  [48, 55, 62, 64], // C with an added D
  [45, 52, 60, 64], // A minor
  [41, 48, 57, 60], // F
  [48, 55, 60, 67], // C, wide open
];
const SCALE = [60, 62, 64, 67, 69, 72, 74, 76];
const ROOM_ECHOES = [0.31, 0.43, 0.59, 0.73];
const LOUDNESS = 0.55;

const pitch = (note) => 440 * 2 ** ((note - 69) / 12);

export function createMusic(context, output) {
  const gain = (value) => { const node = context.createGain(); node.gain.value = value; return node; };
  const lowpass = (frequency) => {
    const node = context.createBiquadFilter();
    node.type = 'lowpass';
    node.frequency.value = frequency;
    node.Q.value = 0.3;
    return node;
  };

  const volume = gain(LOUDNESS);
  volume.connect(output);
  const pads = lowpass(620);
  const notes = lowpass(1500);
  pads.connect(gain(0.6)).connect(volume);
  notes.connect(gain(0.35)).connect(volume);
  // Echoes of uneven lengths blur together into a big, soft room. A true room
  // simulation sounds much the same here but works the processor far harder.
  const room = gain(1);
  pads.connect(gain(0.12)).connect(room);
  notes.connect(gain(0.3)).connect(room);
  for (const seconds of ROOM_ECHOES) {
    const echo = context.createDelay(1);
    echo.delayTime.value = seconds;
    const soften = lowpass(1300);
    room.connect(echo).connect(soften).connect(volume);
    soften.connect(gain(0.7)).connect(echo);
  }

  let next = null;
  let beat = 0;
  let step = 3;
  let rested = 2;

  function tone(type, note, start, attack, hold, release, level, target, detune = 0) {
    const wave = context.createOscillator();
    wave.type = type;
    wave.frequency.value = pitch(note);
    wave.detune.value = detune;
    const shape = gain(0);
    shape.gain.setValueAtTime(0, start);
    shape.gain.linearRampToValueAtTime(level, start + attack);
    shape.gain.setValueAtTime(level, start + attack + hold);
    shape.gain.setTargetAtTime(0, start + attack + hold, release / 4);
    wave.connect(shape).connect(target);
    wave.start(start);
    wave.stop(start + attack + hold + release * 1.5);
  }

  function chord(chordNotes, start) {
    chordNotes.forEach((note, i) => {
      // Two slightly different copies give a slow shimmer. Each chord swells in
      // while the last one is still fading.
      for (const detune of [-3, 3]) tone('triangle', note, start + i * 0.6, 6, BAR - 9, 9, i === 0 ? 0.06 : 0.042, pads, detune);
    });
  }

  function softNote(start, level) {
    // Moves by small steps, turning back at the ends of the scale.
    const move = [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)];
    step = step + move < 0 || step + move >= SCALE.length ? step - move : step + move;
    // Breathes in instead of being struck.
    tone('sine', SCALE[step], start, 0.35, 0.5, 5, level, notes);
  }

  // Writes the music a little ahead of time. Nights are sparser and softer.
  function playUntil(time, night) {
    if (next === null || next < context.currentTime) next = context.currentTime + 0.1;
    while (next < time) {
      if (beat % BEATS === 0) chord(CHORDS[Math.floor(beat / BEATS) % CHORDS.length], next);
      rested += 1;
      // Always leaves room to breathe after a note.
      if (rested > 1 && Math.random() < (night ? 0.3 : 0.5)) {
        softNote(next + Math.random() * 0.3, (night ? 0.05 : 0.07) * (0.75 + Math.random() * 0.4));
        rested = 0;
      }
      beat += 1;
      next += BEAT;
    }
  }

  return {
    playUntil,
    setVolume: (value) => volume.gain.setTargetAtTime(value * LOUDNESS, context.currentTime, 0.4),
  };
}
