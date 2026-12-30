/** The clock on "This sign-in link isn't valid". Only the hands move. */
import { readFileSync } from "node:fs";
import { play, timeline } from "./timeline.mjs";

const LOOP = 4600;
const START = 700;
const BACK = 4500;
const RESTS = 2200;
const SPIN = "animation-timing-function: cubic-bezier(0.3, 0.1, 0.25, 1)";

const HANDS = /<path d="M71 58\.500V69l6\.500 4\.500"(?<look>[^>]*)\/>/u;
const FILE = readFileSync(
  new URL("../../../packages/branding/src/assets/sign-in/mail-expired.svg", import.meta.url),
  "utf8",
);
const INK = 'id="si-late-ink" x1="0" y1="0" x2="0" y2="1"';
if (!(HANDS.test(FILE) && FILE.includes(INK))) {
  throw new Error("The clock hands in mail-expired.svg changed. Update clock.mjs.");
}

/**
 * The file `mail-expired`, with its two hands apart. They stop where the file has them.
 * The gradient gets fixed coordinates, because a vertical line has no width to stretch it over.
 */
const CLOCK = FILE.replace('width="96" height="96" ', 'class="ck" aria-hidden="true" ')
  .replace(INK, 'id="si-late-ink" gradientUnits="userSpaceOnUse" x1="0" y1="58.5" x2="0" y2="73.5"')
  .replace(
    HANDS,
    '<path class="ck-hour" d="M71 69l6.500 4.500"$<look>/><path class="ck-minute" d="M71 58.500V69"$<look>/>',
  );

/** `at` stops it, in milliseconds after the page opened. */
function clock({ at } = {}) {
  const still = at === undefined ? "" : ` style="--at:${-(START + at)}ms;--play:paused"`;
  return `<span class="wf-glass ck-tile"${still}>${CLOCK}</span>`;
}

const move = timeline({ back: BACK, isReset: true, loop: LOOP, start: START });

const styles = `
.ck-tile { inline-size: 124px; block-size: 124px; }
.ck { inline-size: 66%; block-size: 66%; overflow: visible; }
.ck-hour, .ck-minute { transform-origin: 71px 69px; }
${play(LOOP, { ".ck-hour": "ck-hour", ".ck-minute": "ck-minute" })}
${move("ck-minute", [
  [0, `transform: rotate(-1800deg); ${SPIN}`],
  [1800, "transform: rotate(10deg)"],
  [2100, "transform: rotate(0deg)"],
])}
${move("ck-hour", [
  [0, `transform: rotate(-360deg); ${SPIN}`],
  [1800, "transform: rotate(3deg)"],
  [2100, "transform: rotate(0deg)"],
])}
@media (prefers-reduced-motion: reduce) {
  .ck-live { --at: -${START + RESTS}ms; --play: paused; }
}
`;

export { clock, styles };
