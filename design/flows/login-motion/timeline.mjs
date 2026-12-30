const LAST_PERCENT = 100;
const TIMING = /;? ?animation-timing-function: [^;]*/u;

/**
 * Keyframes in milliseconds, inside one loop. `steps` are `[ms after start, css]`. The first step
 * holds until `start`. After `back` the steps run in reverse, or jump to the first one when
 * `isReset` is set. So a still picture is the same loop, stopped.
 */
function timeline({ back, isReset = false, loop, start }) {
  const percent = (ms) => `${((ms / loop) * LAST_PERCENT).toFixed(2)}%`;

  return function move(name, steps) {
    const first = steps[0][1].replace(TIMING, "");
    const length = Math.max(...steps.map(([ms]) => ms));
    const reversed = steps
      .toReversed()
      .map(([ms, css]) => [back + (length - ms), css.replace(TIMING, "")]);
    const [, end] = steps.at(-1);
    const jump = [
      [back, end],
      [back + 1, first],
    ];
    const frames = [
      ...steps.map(([ms, css]) => [start + ms, css]),
      ...(isReset ? jump : reversed),
    ].map(([ms, css]) => `${percent(ms)} { ${css} }`);
    return `@keyframes ${name} { 0% { ${first} } ${frames.join(" ")} 100% { ${first} } }`;
  };
}

/** One rule for each selector. `--at` and `--play` stop the loop at a moment. */
function play(loop, names) {
  return Object.entries(names)
    .map(
      ([selector, name]) =>
        `${selector} { animation: ${name} ${loop}ms cubic-bezier(0.3, 0, 0.2, 1) var(--at, 0ms) infinite var(--play, running); }`,
    )
    .join("\n");
}

export { play, timeline };
