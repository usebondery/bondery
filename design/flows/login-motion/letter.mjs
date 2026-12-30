/** The letter that opens. */
import { play, timeline } from "./timeline.mjs";

const LOOP = 7200;
const SEND = 1500;
const OPEN = 2500;
const BACK = 6000;
const RESTS = 900;
const EASE_IN = "animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6)";
const EASE_OUT = "animation-timing-function: cubic-bezier(0.2, 0.6, 0.3, 1)";

const POCKET =
  "M8 46.500c0-3.300 3.700-5.200 6.400-3.300l24.200 16.900a16.500 16.500 0 0 0 18.800 0l24.200-16.900c2.700-1.900 6.400 0 6.400 3.300V68a18 18 0 0 1-18 18H26A18 18 0 0 1 8 68z";
const BODY = `x="8" y="28" width="80" height="58" rx="18"`;

/**
 * The drawings `mail` and `mail-open` in solid layers, from back to front. No layer is ever
 * see-through against the panel: a light copy fades on top of a tinted one with the same shape.
 */
const LETTER = `<svg class="lt" viewBox="0 0 96 96" fill="none" aria-hidden="true">
<defs><linearGradient id="lt-light" gradientUnits="userSpaceOnUse" x1="0" y1="28" x2="0" y2="86"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#faedff"/></linearGradient><linearGradient id="lt-tint" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#edd9f7"/><stop offset="1" stop-color="#d8b1ea"/></linearGradient><linearGradient id="lt-back" gradientUnits="userSpaceOnUse" x1="0" y1="12" x2="0" y2="58"><stop stop-color="#c186dd"/><stop offset="1" stop-color="#ae62d2"/></linearGradient></defs>
<g class="lt-envelope">
<path class="lt-roof" d="M8 44c0-4.600 2.200-8.800 6-11.400l24.600-17a16.500 16.500 0 0 1 18.800 0l24.600 17c3.800 2.600 6 6.800 6 11.400v14H8z" fill="url(#lt-back)"/>
<rect ${BODY} fill="url(#lt-back)"/><rect class="lt-inside" ${BODY} fill="url(#lt-light)"/>
<g class="lt-paper"><rect x="20" y="10" width="56" height="58" rx="13" fill="#ffffff"/><path class="lt-line" pathLength="1" d="M33 25.500h30"/><path class="lt-line" pathLength="1" d="M33 37h18"/></g>
<path d="${POCKET}" fill="url(#lt-tint)"/><path class="lt-pocket" d="${POCKET}" fill="url(#lt-light)"/>
<path class="lt-flap" d="M13.200 34.600C16.400 30.500 21 28 26 28h44c5 0 9.600 2.500 12.800 6.600L58.200 55.200a16 16 0 0 1-20.400 0z" fill="url(#lt-tint)" stroke="url(#lt-tint)" stroke-width="2" stroke-linejoin="round"/>
</g></svg>`;

/** The letter on its glass tile. `at` stops it, in milliseconds after the link was sent. */
function letter({ at } = {}) {
  const still = at === undefined ? "" : ` style="--at:${-(OPEN + at)}ms;--play:paused"`;
  return `<span class="wf-glass lt-tile"${still}>${LETTER}</span>`;
}

const move = timeline({ back: BACK, loop: LOOP, start: OPEN });
const wait = timeline({ back: BACK, isReset: true, loop: LOOP, start: SEND });

const keyframes = [
  move("lt-envelope", [
    [0, "transform: translateY(-9px)"],
    [150, "transform: translateY(-5px) scale(1.03, 0.96)"],
    [460, "transform: none"],
  ]),
  move("lt-flap", [
    [60, `transform: scaleY(1); ${EASE_IN}`],
    [240, "transform: scaleY(0)"],
  ]),
  move("lt-roof", [
    [225, `transform: scaleY(0.5); ${EASE_OUT}`],
    [440, "transform: scaleY(1.06)"],
    [580, "transform: scaleY(1)"],
  ]),
  move("lt-inside", [
    [80, "opacity: 1"],
    [340, "opacity: 0"],
  ]),
  move("lt-pocket", [
    [80, "opacity: 1"],
    [680, "opacity: 0"],
  ]),
  move("lt-paper", [
    [200, `transform: translateY(19px) scaleY(0.94); ${EASE_OUT}`],
    [540, "transform: translateY(-3px)"],
    [720, "transform: none"],
  ]),
  move("lt-line", [
    [520, "stroke-dashoffset: 1; opacity: 0"],
    [540, "stroke-dashoffset: 0.95; opacity: 1"],
    [820, "stroke-dashoffset: 0; opacity: 1"],
  ]),
  move("lt-tile", [
    [0, "inline-size: 76px; block-size: 76px"],
    [460, "inline-size: 124px; block-size: 124px"],
  ]),
  move("lt-panel", [
    [0, "gap: 6px; padding-block: 20px 54px"],
    [460, "gap: 16px; padding-block: 26px 60px"],
  ]),
  move("lt-before", [
    [0, "opacity: 1; transform: none"],
    [180, "opacity: 0; transform: translateY(-10px)"],
  ]),
  move("lt-after", [
    [110, "opacity: 0; transform: translateY(14px)"],
    [440, "opacity: 1; transform: none"],
  ]),
  move("lt-keyboard", [
    [0, "transform: none"],
    [300, "transform: translateY(100%)"],
  ]),
  wait("lt-ready", [
    [0, "opacity: 1"],
    [60, "opacity: 0"],
  ]),
  wait("lt-sending", [
    [0, "opacity: 0"],
    [60, "opacity: 1"],
  ]),
  wait("lt-float", [
    [0, "transform: none"],
    [250, "transform: translateY(-4px) rotate(-3deg)"],
    [500, "transform: none"],
    [750, "transform: translateY(-4px) rotate(3deg)"],
    [OPEN - SEND, "transform: none"],
  ]),
].join("\n");

const styles = `
.lt-tile { inline-size: 124px; block-size: 124px; }
.lt { inline-size: 66%; block-size: 66%; overflow: visible; }
.lt-envelope { transform-origin: 48px 86px; }
.lt-flap { transform-origin: 48px 28px; }
.lt-roof { transform-origin: 48px 46px; }
.lt-paper { transform-origin: 48px 10px; }
.lt-line { stroke: rgb(193 134 221); stroke-width: 5.5; stroke-linecap: round; stroke-dasharray: 1; }
${play(LOOP, {
  ".lt": "lt-float",
  ".lt-after": "lt-after",
  ".lt-before": "lt-before",
  ".lt-envelope": "lt-envelope",
  ".lt-flap": "lt-flap",
  ".lt-inside": "lt-inside",
  ".lt-line": "lt-line",
  ".lt-paper": "lt-paper",
  ".lt-phone .lt-tile": "lt-tile",
  ".lt-phone .wf-brand": "lt-panel",
  ".lt-phone .wf-keyboard": "lt-keyboard",
  ".lt-pocket": "lt-pocket",
  ".lt-ready": "lt-ready",
  ".lt-roof": "lt-roof",
  ".lt-sending": "lt-sending",
})}
${keyframes}
@media (prefers-reduced-motion: reduce) {
  .lt-live { --at: -${OPEN + RESTS}ms; --play: paused; }
}
`;

export { letter, styles };
