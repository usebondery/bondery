/** The shield with the keyhole, on "Confirm it's you". */
import { play, timeline } from "./timeline.mjs";

const LOOP = 5200;
const ASK = 1000;
const ANSWER = 2600;
const BACK = 4900;
const RESTS = 900;
const EASE_IN = "animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6)";
const EASE_OUT = "animation-timing-function: cubic-bezier(0.2, 0.6, 0.3, 1)";

const SHIELD =
  "M41.800 9.200a13 13 0 0 1 12.400 0c6.800 3.700 14 6 21.500 6.900a12 12 0 0 1 10.500 11.200C87.400 53 76.500 75.500 54.700 87a14.500 14.500 0 0 1-13.400 0C19.500 75.500 8.600 53 9.800 27.300a12 12 0 0 1 10.500-11.200c7.500-.9 14.700-3.200 21.500-6.900z";

/** The drawing `shield`, with a light that passes over it and a keyhole that turns. */
const LOCK = `<svg class="lk" viewBox="0 0 96 96" fill="none" aria-hidden="true">
<defs><linearGradient id="lk-light" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#faedff"/></linearGradient><linearGradient id="lk-tint" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#edd9f7"/><stop offset="1" stop-color="#d8b1ea"/></linearGradient><clipPath id="lk-half"><path d="M48 0h48v96H48z"/></clipPath><clipPath id="lk-shape"><path d="${SHIELD}"/></clipPath></defs>
<path d="${SHIELD}" fill="url(#lk-light)"/><path d="${SHIELD}" fill="url(#lk-tint)" clip-path="url(#lk-half)"/>
<g clip-path="url(#lk-shape)"><path class="lk-shine" d="M-34 0h20l-26 96h-20z" fill="#c186dd" fill-opacity=".38"/></g>
<g class="lk-key"><path class="lk-stem" pathLength="1" d="M48 41v18"/><circle cx="48" cy="41" r="9.500" fill="#8931b2"/><circle class="lk-green" cx="48" cy="41" r="9.500"/></g>
<path class="lk-check" pathLength="1" d="M39 47.500l6.500 6.500 12-13"/>
</svg>`;

/** `answer`: `yes` or `no`. `at` stops it, in milliseconds after the answer. */
function lock({ answer = "yes", at } = {}) {
  const still = at === undefined ? "" : ` style="--at:${-(ANSWER + at)}ms;--play:paused"`;
  return `<span class="wf-glass lk-tile" data-answer="${answer}"${still}>${LOCK}</span>`;
}

const settle = timeline({ back: BACK, isReset: true, loop: LOOP, start: ANSWER });
const wait = timeline({ back: BACK, isReset: true, loop: LOOP, start: ASK });

const keyframes = [
  wait("lk-shine", [
    [0, "transform: none; animation-timing-function: linear"],
    [800, "transform: translateX(170px)"],
    [801, "transform: none; animation-timing-function: linear"],
    [ANSWER - ASK, "transform: translateX(170px)"],
  ]),
  settle("lk-key", [
    [0, `transform: none; ${EASE_IN}`],
    [260, "transform: rotate(90deg)"],
  ]),
  settle("lk-stem", [
    [220, "stroke-dashoffset: 0; opacity: 1"],
    [340, "stroke-dashoffset: 0.98; opacity: 1"],
    [341, "stroke-dashoffset: 1; opacity: 0"],
  ]),
  settle("lk-green", [
    [260, `transform: scale(0); ${EASE_OUT}`],
    [500, "transform: translateX(6px) scale(2.25)"],
    [640, "transform: translateX(6px) scale(2.05)"],
  ]),
  settle("lk-check", [
    [440, "stroke-dashoffset: 1; opacity: 0"],
    [450, "stroke-dashoffset: 0.98; opacity: 1"],
    [700, "stroke-dashoffset: 0; opacity: 1"],
  ]),
  settle("lk-pop", [
    [200, "transform: none"],
    [300, "transform: scale(0.95)"],
    [500, "transform: scale(1.06)"],
    [680, "transform: none"],
  ]),
  settle("lk-shake", [
    [0, "transform: none"],
    [70, "transform: translateX(-5px) rotate(-3deg)"],
    [160, "transform: translateX(5px) rotate(3deg)"],
    [250, "transform: translateX(-3px) rotate(-2deg)"],
    [340, "transform: translateX(2px) rotate(1deg)"],
    [430, "transform: none"],
  ]),
  settle("lk-try", [
    [0, "transform: none"],
    [90, "transform: rotate(22deg)"],
    [220, "transform: rotate(0)"],
  ]),
  wait("lk-ready-again", [
    [0, "opacity: 1"],
    [60, "opacity: 0"],
    [ANSWER - ASK, "opacity: 0"],
    [ANSWER - ASK + 60, "opacity: 1"],
  ]),
  wait("lk-busy-ends", [
    [0, "opacity: 0"],
    [60, "opacity: 1"],
    [ANSWER - ASK, "opacity: 1"],
    [ANSWER - ASK + 60, "opacity: 0"],
  ]),
  wait("lk-ready", [
    [0, "opacity: 1"],
    [60, "opacity: 0"],
  ]),
  wait("lk-busy", [
    [0, "opacity: 0"],
    [60, "opacity: 1"],
  ]),
].join("\n");

const styles = `
.lk-tile { inline-size: 124px; block-size: 124px; }
.lk { inline-size: 66%; block-size: 66%; overflow: visible; transform-origin: 50% 55%; }
.lk-key, .lk-green { transform-origin: 48px 41px; }
.lk-stem { stroke: rgb(137 49 178); stroke-width: 8; stroke-linecap: round; stroke-dasharray: 1; }
.lk-green { fill: rgb(47 158 68); }
.lk-check { stroke: white; stroke-width: 5.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; }
${play(LOOP, {
  ".lk": "lk-pop",
  ".lk-busy": "lk-busy",
  ".lk-check": "lk-check",
  ".lk-green": "lk-green",
  ".lk-key": "lk-key",
  ".lk-ready": "lk-ready",
  ".lk-shine": "lk-shine",
  ".lk-stem": "lk-stem",
})}
[data-answer="no"] .lk { animation-name: lk-shake; }
[data-answer="no"] .lk-key { animation-name: lk-try; }
[data-answer="no"] .lk-stem { animation: none; }
[data-answer="no"] :is(.lk-green, .lk-check) { display: none; }
.wf-phone:has([data-answer="no"]) .lk-ready { animation-name: lk-ready-again; }
.wf-phone:has([data-answer="no"]) .lk-busy { animation-name: lk-busy-ends; }
${keyframes}
@media (prefers-reduced-motion: reduce) {
  .lk-live { --at: -${ANSWER + RESTS}ms; --play: paused; }
}
`;

export { lock, styles };
