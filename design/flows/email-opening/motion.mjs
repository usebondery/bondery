/** The letter that opens. All times are in one loop, so that a still is the loop, stopped. */
const LOOP_MS = 7200;
const SEND = 1500;
const OPEN = 2500;
const BACK = 6000;
const LAST_PERCENT = 100;

const percent = (ms) => `${((ms / LOOP_MS) * LAST_PERCENT).toFixed(2)}%`;

/**
 * Keyframes that hold `closed`, go to `open` between two moments after OPEN, and return the same
 * way after BACK. `mid` adds steps on the way, as `[ms, css]`.
 */
function move(name, { closed, from, mid = [], open, to }) {
  const there = [[from, closed], ...mid, [to, open]];
  const length = Math.max(...there.map(([ms]) => ms));
  const steps = [
    `0% { ${closed} }`,
    ...there.map(([ms, css]) => `${percent(OPEN + ms)} { ${css} }`),
    ...there.toReversed().map(([ms, css]) => `${percent(BACK + (length - ms))} { ${css} }`),
    `100% { ${closed} }`,
  ];
  return `@keyframes ${name} { ${steps.join(" ")} }`;
}

/** The two drawings `mail` and `mail-open` in layers. The first and the last frame are the files. */
const LETTER = `<svg class="eo-letter" viewBox="0 0 96 96" fill="none" aria-hidden="true">
<defs><linearGradient id="eo-light" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#faedff"/></linearGradient><linearGradient id="eo-tint" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#edd9f7"/><stop offset="1" stop-color="#d8b1ea"/></linearGradient><linearGradient id="eo-back" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c186dd"/><stop offset="1" stop-color="#ae62d2"/></linearGradient></defs>
<g class="eo-envelope">
<path class="eo-roof" d="M8 44c0-4.600 2.200-8.800 6-11.400l24.600-17a16.500 16.500 0 0 1 18.800 0l24.600 17c3.800 2.600 6 6.800 6 11.400v14H8z" fill="url(#eo-back)"/>
<g class="eo-paper"><rect x="20" y="10" width="56" height="58" rx="13" fill="#ffffff"/><path class="eo-line" pathLength="1" d="M33 25.500h30"/><path class="eo-line" pathLength="1" d="M33 37h18"/></g>
<path class="eo-pocket" d="M8 46.500c0-3.300 3.700-5.200 6.400-3.300l24.200 16.900a16.500 16.500 0 0 0 18.800 0l24.200-16.900c2.700-1.900 6.400 0 6.400 3.300V68a18 18 0 0 1-18 18H26A18 18 0 0 1 8 68z" fill="url(#eo-tint)"/>
<rect class="eo-front" x="8" y="28" width="80" height="58" rx="18" fill="url(#eo-light)"/>
<path class="eo-flap" d="M13.200 34.600C16.400 30.500 21 28 26 28h44c5 0 9.600 2.500 12.800 6.600L58.200 55.200a16 16 0 0 1-20.400 0z" fill="url(#eo-tint)" stroke="url(#eo-tint)" stroke-width="2" stroke-linejoin="round"/>
</g></svg>`;

/** The letter on its glass tile. `at` stops it, in milliseconds after the link was sent. */
function letter({ at } = {}) {
  const still = at === undefined ? "" : ` style="--eo-at:${-(OPEN + at)}ms;--eo-play:paused"`;
  return `<span class="wf-glass eo-tile"${still}>${LETTER}</span>`;
}

const keyframes = [
  move("eo-envelope", {
    closed: "transform: translateY(-9px)",
    from: 0,
    mid: [[140, "transform: translateY(-5px) scale(1.04, 0.94)"]],
    open: "transform: none",
    to: 420,
  }),
  move("eo-flap", {
    closed: "transform: scaleY(1); opacity: 1",
    from: 100,
    mid: [[290, "transform: scaleY(0.04); opacity: 1"]],
    open: "transform: scaleY(0); opacity: 0",
    to: 300,
  }),
  move("eo-front", { closed: "opacity: 1", from: 260, open: "opacity: 0", to: 400 }),
  move("eo-inside", { closed: "opacity: 0", from: 240, open: "opacity: 1", to: 280 }),
  move("eo-roof", {
    closed: "transform: scaleY(0.3); opacity: 0",
    from: 280,
    mid: [
      [300, "transform: scaleY(0.34); opacity: 1"],
      [460, "transform: scaleY(1.08); opacity: 1"],
    ],
    open: "transform: scaleY(1); opacity: 1",
    to: 560,
  }),
  move("eo-paper", {
    closed: "transform: translateY(17px); opacity: 0",
    from: 260,
    mid: [
      [290, "transform: translateY(17px); opacity: 1"],
      [340, "transform: translateY(17px); opacity: 1"],
      [600, "transform: translateY(-4px); opacity: 1"],
    ],
    open: "transform: none; opacity: 1",
    to: 740,
  }),
  move("eo-line", {
    closed: "stroke-dashoffset: 1; opacity: 0",
    from: 560,
    mid: [[580, "stroke-dashoffset: 0.95; opacity: 1"]],
    open: "stroke-dashoffset: 0; opacity: 1",
    to: 820,
  }),
  move("eo-tile", {
    closed: "inline-size: 76px; block-size: 76px",
    from: 0,
    open: "inline-size: 124px; block-size: 124px",
    to: 460,
  }),
  move("eo-panel", {
    closed: "gap: 6px; padding-block: 20px 54px",
    from: 0,
    open: "gap: 16px; padding-block: 26px 60px",
    to: 460,
  }),
  move("eo-before", {
    closed: "opacity: 1; transform: none",
    from: 0,
    open: "opacity: 0; transform: translateY(-10px)",
    to: 180,
  }),
  move("eo-after", {
    closed: "opacity: 0; transform: translateY(14px)",
    from: 110,
    open: "opacity: 1; transform: none",
    to: 440,
  }),
  move("eo-keyboard", {
    closed: "transform: none",
    from: 0,
    open: "transform: translateY(100%)",
    to: 300,
  }),
  `@keyframes eo-ready { 0%, ${percent(SEND)} { opacity: 1; } ${percent(SEND + 60)}, ${percent(BACK)} { opacity: 0; } ${percent(BACK + 60)}, 100% { opacity: 1; } }`,
  `@keyframes eo-sending { 0%, ${percent(SEND)} { opacity: 0; } ${percent(SEND + 60)}, ${percent(BACK)} { opacity: 1; } ${percent(BACK + 60)}, 100% { opacity: 0; } }`,
  `@keyframes eo-float { 0%, ${percent(SEND)} { transform: none; } ${percent(SEND + 250)} { transform: translateY(-4px) rotate(-3deg); } ${percent(SEND + 500)} { transform: none; } ${percent(SEND + 750)} { transform: translateY(-4px) rotate(3deg); } ${percent(OPEN)}, 100% { transform: none; } }`,
].join("\n");

const animated = Object.entries({
  ".eo-after": "eo-after",
  ".eo-before": "eo-before",
  ".eo-envelope": "eo-envelope",
  ".eo-flap": "eo-flap",
  ".eo-front": "eo-front",
  ".eo-letter": "eo-float",
  ".eo-line": "eo-line",
  ".eo-live .wf-keyboard": "eo-keyboard",
  ".eo-paper": "eo-paper",
  ".eo-phone .eo-tile": "eo-tile",
  ".eo-phone .wf-brand": "eo-panel",
  ".eo-pocket": "eo-inside",
  ".eo-ready": "eo-ready",
  ".eo-roof": "eo-roof",
  ".eo-sending": "eo-sending",
})
  .map(
    ([selector, name]) =>
      `${selector} { animation: ${name} ${LOOP_MS}ms cubic-bezier(0.3, 0, 0.2, 1) var(--eo-at, 0ms) infinite var(--eo-play, running); }`,
  )
  .join("\n");

const styles = `
.eo-tile { inline-size: var(--eo-size, 124px); block-size: var(--eo-size, 124px); }
.eo-letter { inline-size: 66%; block-size: 66%; overflow: visible; }
.eo-envelope { transform-origin: 48px 86px; }
.eo-flap { transform-origin: 48px 28px; }
.eo-roof { transform-origin: 48px 46px; }
.eo-line { stroke: rgb(193 134 221); stroke-width: 5.5; stroke-linecap: round; stroke-dasharray: 1; }
.eo-layers, .eo-send { display: grid; }
.eo-layers > *, .eo-send > * { grid-area: 1 / 1; }
.eo-before, .eo-after { display: grid; gap: 12px; align-content: start; }
.eo-live, .eo-live > .wf-figure { display: contents; }
${animated}
${keyframes}
@media (prefers-reduced-motion: reduce) {
  .eo-live { --eo-at: -${OPEN + 900}ms; --eo-play: paused; }
}
`;

export { letter, styles };
