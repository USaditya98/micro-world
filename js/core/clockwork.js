// Works out the coming hour in small slices between pictures, so that no single picture has to
// wait for all of it. The order of the work stays the same, and so does what comes out.
//
// hourOf(world, report) is a generator. It may stop anywhere, and yields true when all is done
// but the last step, which moves the clock.
export function createClockwork(hourOf, now = () => performance.now()) {
  let steps = null, ready = false, spent = 0, usual = 20;

  function work(ms) {
    if (!steps || ready) return;
    const from = now();
    do ready = steps.next().value === true; while (!ready && now() - from < ms);
    spent += now() - from;
  }

  return {
    get on() { return steps !== null; },
    // Milliseconds of work that are probably left before the hour can end.
    get left() { return ready ? 0 : Math.max(1, usual - spent); },
    begin(world, report) {
      steps = hourOf(world, report);
      ready = false;
      spent = 0;
    },
    work,
    // Everything but the clock, so that others may change the world.
    settle: () => work(Infinity),
    end() {
      work(Infinity);
      const from = now();
      while (!steps.next().done);
      steps = null;
      spent += now() - from;
      // Quick to notice that hours have become longer, and slow to forget it.
      usual = Math.max(spent, usual * 0.95 + spent * 0.05);
    },
  };
}
