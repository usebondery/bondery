/**
 * A name tag that loses its name, for the page after an account is deleted. It has the colors of the
 * login drawings and matches the icon of the email. The motion plays once, and a board repeats it.
 */
import { play, timeline } from "../login-motion/timeline.mjs";

const LOOP = 6400;
const START = 900;
const BACK = 6200;
const RESTS = 3000;
const LIGHT = 'fill="url(#gb-light)"';
const TINT = 'fill="url(#gb-tint)"';
const INK = 'fill="url(#gb-ink)"';
const CLIP = 'stroke="#e6cdf3"';

const stops = (from, to) =>
  `x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
/** The gradients of the login drawings. They are on the page once. */
const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="gb-light" ${stops("#ffffff", "#faedff")}<linearGradient id="gb-tint" ${stops("#edd9f7", "#d8b1ea")}<linearGradient id="gb-ink" ${stops("#a34bcb", "#7a2aa0")}</defs></svg>`;

/** The name in handwriting, one path for each letter. The last letter goes away first. */
const LETTERS = [
  "M26 74V60l8 9.500L42 60V74",
  "M52 66v8M52 59.500v.1",
  "M71 69.500a4.700 4.700 0 1 1-9.400 0 4.700 4.700 0 0 1 9.400 0zM71 65v9",
];
const NAME = LETTERS.map(
  (letter, index) => `<path class="gb-letter gb-letter-${index}" pathLength="100" d="${letter}"/>`,
).join("");

const DRAWING = `<g class="gb-tag"><path d="M29 4l19 26L67 4" ${CLIP} stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="8" y="30" width="80" height="62" rx="16" ${LIGHT}/><rect x="37" y="38" width="22" height="7.500" rx="3.750" ${INK}/>
<rect class="gb-empty" x="19.500" y="55" width="57" height="25" rx="9"/>${NAME}
<rect x="42" y="21" width="12" height="21" rx="6" ${TINT} stroke="#a34bcb" stroke-width="2.500"/></g>`;

/** `at` stops it, in milliseconds after the motion started. `size` is the glass tile. */
function scene({ at, size = 124 } = {}) {
  const still = at === undefined ? "" : `;--at:${-(START + at)}ms;--play:paused`;
  return `<span class="wf-glass gb-tile" style="inline-size:${size}px;block-size:${size}px;border-radius:${size * 0.3}px${still}"><svg class="gb" viewBox="-8 0 112 96" fill="none" aria-hidden="true">${DRAWING}</svg></span>`;
}

const move = timeline({ back: BACK, isReset: true, loop: LOOP, start: START });
const keyframes = [
  ...LETTERS.map((_, index) => {
    const start = 300 + (LETTERS.length - 1 - index) * 480;
    return move(`gb-letter-${index}`, [
      [start, "stroke-dashoffset: 0; opacity: 1"],
      [start + 460, "stroke-dashoffset: 100; opacity: 1"],
      [start + 470, "stroke-dashoffset: 100; opacity: 0"],
    ]);
  }),
  move("gb-empty", [
    [1600, "opacity: 0"],
    [2200, "opacity: 1"],
  ]),
  move("gb-tag", [
    [0, "transform: none"],
    [260, "transform: rotate(-3deg)"],
    [1800, "transform: rotate(3deg)"],
    [2200, "transform: rotate(-6deg)"],
    [2600, "transform: rotate(3deg)"],
    [3000, "transform: none"],
  ]),
].join("\n");

const styles = `
.gb-tile { overflow: hidden; }
.gb-tile .gb { inline-size: 78%; block-size: 78%; overflow: visible; }
.gb-tag { transform-origin: 48px -10px; }
.gb-letter { stroke: #7a2aa0; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 100 200; }
.gb-empty { stroke: #a34bcb; stroke-width: 4; stroke-linecap: round; stroke-dasharray: 0.1 8.6; }
${play(LOOP, {
  ".gb-empty": "gb-empty",
  ".gb-tag": "gb-tag",
  ...Object.fromEntries(LETTERS.map((_, index) => [`.gb-letter-${index}`, `gb-letter-${index}`])),
})}
${keyframes}
@media (prefers-reduced-motion: reduce) { .gb { --at: -${START + RESTS}ms; --play: paused; } }
`;

export { defs, scene, styles };
