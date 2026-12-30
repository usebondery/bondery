/** The drawing for a page that does not exist. The colors come from the screen, so it works in both themes. */

const DOTS = [98, 118, 138];

/** A chat. The greeting was read, and the answer never came. The bubble is flat, without a shine. */
export function chatArt(size = 340) {
  const dots = DOTS.map(
    (x, index) => `<circle class="nf-dot" cx="${x}" cy="138" r="6" style="--dot:${index}"/>`,
  ).join("");
  const drawing = [
    `<path class="nf-bubble" d="M150 12H296A28 28 0 0 1 324 40V62A8 8 0 0 1 316 70H150A29 29 0 0 1 150 12Z"/>`,
    `<text class="nf-said" x="222" y="48">Hi! You there?</text>`,
    `<path class="nf-read" d="M266 88l5 5 10-11M274 93l1 0 10-11"/><text class="nf-seen" x="324" y="93">Read</text>`,
    `<circle class="nf-gap" cx="36" cy="146" r="20"/>`,
    `<path class="nf-gap" d="M96 110H142A28 28 0 0 1 142 166H76A8 8 0 0 1 68 158V138A28 28 0 0 1 96 110Z"/>`,
    dots,
  ].join("");
  return `<svg class="nf-art" viewBox="0 0 340 180" width="${size}" role="img" aria-label="A chat in which nobody answers">${drawing}</svg>`;
}

export const artStyles = `
.nf-art { max-inline-size: 100%; block-size: auto; overflow: visible; }
.nf-gap, .nf-read { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.nf-gap { stroke: color-mix(in srgb, var(--wf-accent) 60%, var(--wf-body)); stroke-width: 3.5; stroke-dasharray: 0.1 9.7; }
.nf-bubble { fill: var(--wf-primary); }
.nf-art text { font-family: inherit; text-anchor: middle; }
.nf-said { font-size: 21px; font-weight: 500; fill: white; }
.nf-art .nf-seen { font-size: 14px; fill: var(--wf-dimmed); text-anchor: end; }
.nf-read { stroke: var(--wf-accent); stroke-width: 2; }
.nf-dot { fill: color-mix(in srgb, var(--wf-accent) 46%, var(--wf-body)); animation: nf-type 7s infinite; animation-delay: calc(var(--dot) * 0.16s); }
@keyframes nf-type {
  0%, 70%, 78%, 86%, 94%, 100% { transform: none; }
  74%, 82%, 90% { transform: translateY(-7px); }
}
@media (prefers-reduced-motion: reduce) { .nf-dot { animation: none; } }
`;
