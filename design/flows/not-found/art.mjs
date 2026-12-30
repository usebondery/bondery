/** Three drawings for a page that does not exist. The colors come from the screen, so they work in both themes. */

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

/** A: a network of people, as on the graph page, with one place that nobody fills. */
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

/** B: a chat. The greeting was read, and the answer never came. */
export function chatArt(size = 340) {
  const dots = [98, 118, 138]
    .map((x, index) => `<circle class="nf-dot" cx="${x}" cy="138" r="6" style="--dot:${index}"/>`)
    .join("");
  return draw({ label: "A chat in which nobody answers", size, viewBox: "0 0 340 180" }, (fill) =>
    [
      `<path d="M150 12H296A28 28 0 0 1 324 40V62A8 8 0 0 1 316 70H150A29 29 0 0 1 150 12Z" style="fill:${fill}"/>`,
      `<text class="nf-said" x="222" y="48">Hi! You there?</text>`,
      `<path class="nf-read" d="M266 88l5 5 10-11M274 93l1 0 10-11"/><text class="nf-seen" x="324" y="93">Read</text>`,
      `<circle class="nf-gap" cx="36" cy="146" r="20"/>`,
      `<path class="nf-gap" d="M96 110H142A28 28 0 0 1 142 166H76A8 8 0 0 1 68 158V138A28 28 0 0 1 96 110Z"/>`,
      dots,
    ].join(""),
  );
}

/** C: a name badge from a networking event, with no name on it. */
export function badgeArt(size = 340) {
  return draw(
    { label: "A name badge without a name", size, viewBox: "0 0 340 210" },
    (fill) =>
      `<g class="nf-badge">${[
        `<path class="nf-strap" d="M118 0L164 46M222 0L176 46"/>`,
        `<rect class="nf-clip" x="158" y="40" width="24" height="22" rx="6"/>`,
        `<rect class="nf-card" x="68" y="58" width="204" height="142" rx="20"/>`,
        `<path d="M88 58H252A20 20 0 0 1 272 78V122H68V78A20 20 0 0 1 88 58Z" style="fill:${fill}"/>`,
        `<rect x="154" y="66" width="32" height="6" rx="3" fill="white" opacity="0.55"/>`,
        `<text class="nf-hello" x="170" y="97">HELLO</text><text class="nf-name" x="170" y="113">my name is</text>`,
        `<path class="nf-gap" d="M100 178H240"/><path class="nf-caret" d="M104 142V166"/>`,
      ].join("")}</g>`,
  );
}

export const artStyles = `
.nf-art { max-inline-size: 100%; block-size: auto; overflow: visible; }
.nf-glow { stop-color: color-mix(in srgb, var(--wf-panel-from) 45%, white); }
.nf-from { stop-color: var(--wf-panel-from); }
.nf-to { stop-color: var(--wf-panel-to); }
.nf-art path, .nf-gap { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.nf-shadow { fill: var(--wf-text); opacity: 0.12; }
.nf-gap { stroke: color-mix(in srgb, var(--wf-accent) 60%, var(--wf-body)); stroke-width: 3.5; stroke-dasharray: 0.1 9.7; }
.nf-trail { stroke: color-mix(in srgb, var(--wf-accent) 45%, var(--wf-body)); stroke-width: 3.5; stroke-dasharray: 0.1 9; }
.nf-line { stroke: color-mix(in srgb, var(--wf-accent) 32%, var(--wf-body)); stroke-width: 3.5; }
.nf-node { fill: color-mix(in srgb, var(--wf-accent) 26%, var(--wf-body)); }
.nf-node[data-tone="1"] { fill: color-mix(in srgb, var(--wf-accent) 46%, var(--wf-body)); }
.nf-ball { transform-box: fill-box; animation: nf-fall 7s infinite; }
.nf-art text { font-family: inherit; text-anchor: middle; }
.nf-said { font-size: 21px; font-weight: 500; fill: white; }
.nf-art .nf-seen { font-size: 14px; fill: var(--wf-dimmed); text-anchor: end; }
.nf-read { stroke: var(--wf-accent); stroke-width: 2; }
.nf-dot { fill: color-mix(in srgb, var(--wf-accent) 46%, var(--wf-body)); animation: nf-type 7s infinite; animation-delay: calc(var(--dot) * 0.16s); }
.nf-strap { stroke: color-mix(in srgb, var(--wf-accent) 46%, var(--wf-body)); stroke-width: 13; }
.nf-clip { fill: color-mix(in srgb, var(--wf-accent) 26%, var(--wf-body)); stroke: var(--wf-body); stroke-width: 3; }
.nf-card { fill: var(--wf-body); stroke: color-mix(in srgb, var(--wf-accent) 32%, var(--wf-body)); stroke-width: 3; }
.nf-hello { font-size: 25px; font-weight: 700; letter-spacing: 3px; fill: white; }
.nf-name { font-size: 13px; fill: white; }
.nf-caret { stroke: var(--wf-accent); stroke-width: 3.5; animation: nf-blink 1.2s steps(1) infinite; }
.nf-badge { transform: rotate(-4deg); transform-origin: 170px 0; animation: nf-swing 7s ease-in-out infinite; }
/* It rests first, so a still picture shows the end. */
@keyframes nf-fall {
  0%, 78%, 100% { transform: none; }
  79%, 82% { transform: translate(var(--from-x), var(--from-y)); animation-timing-function: ease-in; }
  88% { transform: translate(-30px, 0); animation-timing-function: ease-out; }
  91% { transform: translate(-16px, -16px); animation-timing-function: ease-in; }
}
@keyframes nf-type {
  0%, 70%, 78%, 86%, 94%, 100% { transform: none; }
  74%, 82%, 90% { transform: translateY(-7px); }
}
@keyframes nf-blink { 60% { opacity: 0; } }
@keyframes nf-swing {
  0%, 74%, 100% { transform: rotate(-4deg); }
  80% { transform: rotate(7deg); }
  87% { transform: rotate(-8deg); }
  94% { transform: rotate(-1deg); }
}
@media (prefers-reduced-motion: reduce) { .nf-ball, .nf-dot, .nf-badge, .nf-caret { animation: none; } }
`;
