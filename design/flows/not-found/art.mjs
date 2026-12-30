/** Three drawings of a lost ball. The colors come from the screen, so they work in both themes. */

/** Ids of gradients must differ, because one page holds many copies of a drawing. */
let count = 0;

function draw({ label, size, viewBox }, body) {
  count += 1;
  const id = `nf-ball-${count}`;
  const gradient = `<defs><radialGradient id="${id}" cx="0.34" cy="0.26" r="0.85"><stop class="nf-glow"/><stop class="nf-from" offset="0.42"/><stop class="nf-to" offset="1"/></radialGradient></defs>`;
  const drawing = body(`url(#${id})`);
  return `<svg class="nf-art" viewBox="${viewBox}" width="${size}" role="img" aria-label="${label}">${gradient}${drawing}</svg>`;
}

/** The ball sits at its resting place. The motion moves it in from `--from-x` and `--from-y`. */
function ball({ fill, fromX, fromY, move, radius, x, y }) {
  const shine = `<ellipse cx="${x - radius * 0.34}" cy="${y - radius * 0.42}" rx="${radius * 0.26}" ry="${radius * 0.15}" transform="rotate(-32 ${x - radius * 0.34} ${y - radius * 0.42})" fill="white" opacity="0.65"/>`;
  return `<g class="nf-ball" data-move="${move}" style="--from-x:${fromX}px;--from-y:${fromY}px"><circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>${shine}</g>`;
}

function shadow(x, y, width) {
  return `<ellipse class="nf-shadow" cx="${x}" cy="${y}" rx="${width}" ry="${width * 0.16}"/>`;
}

/** A: the ball bounced away from its place, and the bounces show the way. */
export function bounceArt(size = 340) {
  return draw({ label: "A ball that bounced away", size, viewBox: "0 0 340 170" }, (fill) =>
    [
      `<path class="nf-ground" d="M16 148H324"/>`,
      `<circle class="nf-gap" cx="62" cy="112" r="31"/>`,
      `<path class="nf-trail" d="M74 74C98 12 134 26 152 142C166 74 192 72 208 142C216 112 226 108 236 118"/>`,
      shadow(272, 148, 28),
      ball({ fill, fromX: -210, fromY: 0, move: "bounce", radius: 31, x: 272, y: 116 }),
    ].join(""),
  );
}

/** B: the zero of 404 is a hole, and the ball that filled it lies next to the number. */
export function numberArt(size = 380) {
  return draw(
    { label: "404, with a ball in the place of the zero", size, viewBox: "0 0 470 190" },
    (fill) =>
      [
        `<path class="nf-ground" d="M16 164H454"/>`,
        `<path class="nf-digit" d="M78 36L34 116H106M88 82V162"/>`,
        `<circle class="nf-hole" cx="182" cy="104" r="50"/>`,
        `<path class="nf-hole-edge" d="M139 80A50 50 0 0 1 225 80"/>`,
        `<path class="nf-digit" d="M304 36L260 116H332M314 82V162"/>`,
        shadow(404, 164, 36),
        ball({ fill, fromX: -222, fromY: -22, move: "roll", radius: 38, x: 404, y: 126 }),
      ].join(""),
  );
}

/** C: a network of people, as on the graph page, with one place that nobody fills. */
export function networkArt(size = 340) {
  const nodes = [
    [52, 74, 20],
    [128, 34, 15],
    [118, 124, 24],
    [288, 40, 17],
  ];
  return draw({ label: "A network with one ball missing", size, viewBox: "0 0 340 180" }, (fill) =>
    [
      `<path class="nf-line" d="M52 74L128 34M52 74L118 124M128 34L118 124"/>`,
      `<path class="nf-trail" d="M144 40L176 56M142 114L176 92M232 62L270 46"/>`,
      nodes
        .map(
          ([x, y, r], index) =>
            `<circle class="nf-node" data-tone="${index % 2}" cx="${x}" cy="${y}" r="${r}"/>`,
        )
        .join(""),
      `<circle class="nf-gap" cx="204" cy="74" r="28"/>`,
      shadow(262, 168, 25),
      ball({ fill, fromX: -58, fromY: -66, move: "fall", radius: 28, x: 262, y: 140 }),
    ].join(""),
  );
}

export const artStyles = `
.nf-art { max-inline-size: 100%; block-size: auto; overflow: visible; }
.nf-glow { stop-color: color-mix(in srgb, var(--wf-panel-from) 45%, white); }
.nf-from { stop-color: var(--wf-panel-from); }
.nf-to { stop-color: var(--wf-panel-to); }
.nf-art path, .nf-gap, .nf-hole-edge { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.nf-ground { stroke: var(--wf-border); stroke-width: 3; }
.nf-shadow { fill: var(--wf-text); opacity: 0.12; }
.nf-gap { stroke: color-mix(in srgb, var(--wf-accent) 60%, var(--wf-body)); stroke-width: 3.5; stroke-dasharray: 0.1 9.7; }
.nf-trail { stroke: color-mix(in srgb, var(--wf-accent) 45%, var(--wf-body)); stroke-width: 3.5; stroke-dasharray: 0.1 9; }
.nf-digit { stroke: var(--wf-accent); stroke-width: 22; }
.nf-hole { fill: color-mix(in srgb, var(--wf-accent) 20%, var(--wf-body)); }
.nf-hole-edge { stroke: color-mix(in srgb, var(--wf-accent) 42%, var(--wf-body)); stroke-width: 7; }
.nf-line { stroke: color-mix(in srgb, var(--wf-accent) 32%, var(--wf-body)); stroke-width: 3.5; }
.nf-node { fill: color-mix(in srgb, var(--wf-accent) 26%, var(--wf-body)); }
.nf-node[data-tone="1"] { fill: color-mix(in srgb, var(--wf-accent) 46%, var(--wf-body)); }
.nf-ball { transform-box: fill-box; animation: nf-roll 7s infinite; }
.nf-ball[data-move="bounce"] { animation-name: nf-bounce; }
.nf-ball[data-move="fall"] { animation-name: nf-fall; }
/* It rests first, so a still picture shows the end. */
@keyframes nf-roll {
  0%, 78%, 100% { transform: none; }
  79%, 82% { transform: translate(var(--from-x), var(--from-y)); }
  86% { transform: translate(calc(var(--from-x) * 0.72), 0); animation-timing-function: ease-out; }
}
@keyframes nf-bounce {
  0%, 78%, 100% { transform: none; }
  79%, 81% { transform: translate(var(--from-x), 0); animation-timing-function: ease-out; }
  84% { transform: translate(-160px, -76px); animation-timing-function: ease-in; }
  88% { transform: translate(-120px, 0); animation-timing-function: ease-out; }
  90.5% { transform: translate(-92px, -40px); animation-timing-function: ease-in; }
  93% { transform: translate(-64px, 0); animation-timing-function: ease-out; }
}
@keyframes nf-fall {
  0%, 78%, 100% { transform: none; }
  79%, 82% { transform: translate(var(--from-x), var(--from-y)); animation-timing-function: ease-in; }
  88% { transform: translate(-30px, 0); animation-timing-function: ease-out; }
  91% { transform: translate(-16px, -16px); animation-timing-function: ease-in; }
}
@media (prefers-reduced-motion: reduce) { .nf-ball { animation: none; } }
`;
