/** One loop: wait, connect, turn green, hold. A still picture is the same loop, stopped. */
export const styles = `
.cn {
  --loop: 5.5s;
  --at: 0s;
  --play: running;
  --u: calc(1px * var(--cn-scale, 1));
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  block-size: calc(124 * var(--u));
}
.cn[data-state="idle"] { --at: -0.4s; --play: paused; }
.cn[data-state="connecting"] { --at: -2s; --play: paused; }
.cn[data-state="done"] { --at: -4.4s; --play: paused; }
.cn[data-state="failed"] { --at: -0.4s; --play: paused; }
.cn *, .cn-before, .cn-after {
  animation-duration: var(--loop, 5.5s);
  animation-timing-function: cubic-bezier(0.3, 0, 0.2, 1);
  animation-delay: var(--at, 0s);
  animation-iteration-count: infinite;
  animation-play-state: var(--play, running);
}
.cn-tile, .cn-result, .cn-node, .cn-badge, .cn-badge-front { display: grid; place-items: center; }
.cn-tile {
  flex: none;
  inline-size: calc(76 * var(--u));
  block-size: calc(76 * var(--u));
  background: linear-gradient(rgb(255 255 255), rgb(250 240 255));
  border-radius: 30%;
  box-shadow: 0 calc(10 * var(--u)) calc(24 * var(--u)) rgb(60 10 90 / 28%), inset 0 0 0 1px rgb(255 255 255 / 60%);
}
.cn-logo, .cn-bondery, .cn-star { inline-size: 54%; block-size: 54%; object-fit: contain; }
.cn-star { fill: rgb(137 49 178); }
.cn-result { position: absolute; inset: 0; background: rgb(47 158 68); border-radius: inherit; }
.cn-result[data-failed] { background: rgb(224 49 49); }
.cn-check, .cn-cross { inline-size: 74%; block-size: 74%; fill: none; stroke: white; stroke-width: 2.8; stroke-linecap: round; stroke-linejoin: round; }
.cn-check path { stroke-dasharray: 1; animation: inherit; animation-name: cn-draw; }
@keyframes cn-draw { 0%, 52% { stroke-dashoffset: 1; opacity: 0; } 53% { opacity: 1; } 61%, 96% { stroke-dashoffset: 0; opacity: 1; } 97%, 100% { stroke-dashoffset: 0; opacity: 0; } }

/* A: line */
.cn-track { position: relative; display: grid; flex: none; place-items: center; inline-size: calc(116 * var(--u)); block-size: 100%; }
.cn-track i { position: absolute; inset-inline: calc(8 * var(--u)); block-size: calc(4 * var(--u)); border-radius: 9px; }
.cn-flow {
  opacity: 0.6;
  background: radial-gradient(circle, white 0 calc(2 * var(--u)), transparent calc(2.4 * var(--u))) 0 50% / calc(10 * var(--u)) 100% repeat-x;
  animation-name: cn-flow;
  animation-timing-function: linear;
}
@keyframes cn-flow { 0%, 27% { background-position-x: 0; opacity: 0.6; } 30% { opacity: 1; } 50% { background-position-x: calc(66 * var(--u)); opacity: 1; } 54%, 96% { background-position-x: calc(66 * var(--u)); opacity: 0; } 100% { opacity: 0.6; } }
.cn-solid { background: white; animation-name: cn-solid; transform: scaleX(0); }
@keyframes cn-solid { 0%, 48% { transform: scaleX(0); opacity: 1; } 56%, 95% { transform: scaleX(1); opacity: 1; } 99%, 100% { transform: scaleX(1); opacity: 0; } }
.cn-node {
  position: relative;
  inline-size: calc(34 * var(--u));
  block-size: calc(34 * var(--u));
  color: rgb(137 49 178);
  background: white;
  border-radius: 50%;
  box-shadow: 0 0 0 calc(5 * var(--u)) rgb(147 63 187), 0 calc(6 * var(--u)) calc(14 * var(--u)) rgb(60 10 90 / 30%);
  animation-name: cn-node;
}
@keyframes cn-node { 0%, 48% { transform: scale(1); } 55% { transform: scale(1.28); } 61%, 95% { transform: scale(1.12); } 100% { transform: scale(1); } }
.cn-node > svg { inline-size: 54%; block-size: 54%; }
.cn-node .cn-result, .cn-badge .cn-result { animation-name: cn-green; }
@keyframes cn-green { 0%, 48% { opacity: 0; transform: scale(0.4); } 55%, 95% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1); } }

/* B: merge */
.cn-merge .cn-tile { inline-size: calc(88 * var(--u)); block-size: calc(88 * var(--u)); }
.cn-merge .cn-tile[data-side="start"] { flex: none; margin-inline-end: calc(-4 * var(--u)); animation-name: cn-start; }
.cn-merge .cn-tile[data-side="end"] { margin-inline-start: calc(-4 * var(--u)); box-shadow: 0 0 0 calc(5 * var(--u)) rgb(150 66 190), 0 calc(10 * var(--u)) calc(24 * var(--u)) rgb(60 10 90 / 28%); animation-name: cn-end; }
@keyframes cn-start { 0%, 26% { transform: translateX(0) rotate(-5deg); opacity: 1; } 36% { transform: translateX(-9%) rotate(-8deg); } 48% { transform: translateX(46%) rotate(0) scale(0.94); opacity: 1; } 52%, 95% { transform: translateX(46%) scale(0.8); opacity: 0; } 96% { transform: translateX(0) rotate(-5deg); opacity: 0; } 100% { transform: translateX(0) rotate(-5deg); opacity: 1; } }
@keyframes cn-end { 0%, 26% { transform: translateX(0) rotate(5deg); opacity: 1; } 36% { transform: translateX(9%) rotate(8deg); } 48% { transform: translateX(-46%) rotate(0) scale(0.94); opacity: 1; } 52%, 95% { transform: translateX(-46%) scale(0.8); opacity: 0; } 96% { transform: translateX(0) rotate(5deg); opacity: 0; } 100% { transform: translateX(0) rotate(5deg); opacity: 1; } }
.cn-merge > .cn-result { inset: auto; inline-size: calc(92 * var(--u)); block-size: calc(92 * var(--u)); border-radius: 30%; box-shadow: 0 calc(10 * var(--u)) calc(26 * var(--u)) rgb(40 10 70 / 34%); animation-name: cn-pop; }
@keyframes cn-pop { 0%, 46% { opacity: 0; transform: scale(0.7); } 50% { opacity: 1; } 55% { opacity: 1; transform: scale(1.12); } 61%, 94% { opacity: 1; transform: scale(1); } 97%, 100% { opacity: 0; transform: scale(0.9); } }
.cn-ripple { position: absolute; inline-size: calc(92 * var(--u)); block-size: calc(92 * var(--u)); border: calc(3 * var(--u)) solid white; border-radius: 30%; opacity: 0; animation-name: cn-ripple; }
@keyframes cn-ripple { 0%, 51% { opacity: 0; transform: scale(1); } 53% { opacity: 0.6; } 68%, 100% { opacity: 0; transform: scale(1.36); } }
.cn-merge[data-state="failed"] .cn-tile[data-side="start"] { margin-inline-end: calc(16 * var(--u)); }
.cn-merge[data-state="failed"] .cn-tile[data-side="end"] { margin-inline-start: calc(16 * var(--u)); box-shadow: 0 calc(10 * var(--u)) calc(24 * var(--u)) rgb(60 10 90 / 28%); }
.cn-merge[data-state="failed"] > .cn-result { inline-size: calc(44 * var(--u)); block-size: calc(44 * var(--u)); border-radius: 50%; box-shadow: 0 0 0 calc(5 * var(--u)) rgb(150 66 190); }

/* C: badge */
.cn-badge { position: absolute; inset-block-start: calc(78 * var(--u)); inset-inline-start: calc(50% + 22 * var(--u)); inline-size: calc(42 * var(--u)); block-size: calc(42 * var(--u)); border-radius: 50%; }
.cn-badge.cn { position: relative; inset: auto; inline-size: auto; block-size: calc(124 * var(--u)); border-radius: 0; }
.cn-badge > .cn-tile { inline-size: calc(108 * var(--u)); block-size: calc(108 * var(--u)); }
.cn-badge > .cn-tile > * { inline-size: 58%; block-size: 58%; }
.cn-badge-front { position: absolute; inset: 0; background: white; border-radius: 50%; box-shadow: 0 0 0 calc(5 * var(--u)) rgb(141 54 182); }
.cn-badge-front .cn-bondery { inline-size: 60%; block-size: 60%; }
.cn-ring { position: absolute; inset: calc(-5 * var(--u)); z-index: 1; border-radius: 50%; border: calc(4 * var(--u)) solid transparent; border-block-start-color: white; border-inline-end-color: white; opacity: 0; animation-name: cn-ring; animation-timing-function: linear; }
@keyframes cn-ring { 0%, 27% { opacity: 0; transform: rotate(0); } 30%, 47% { opacity: 1; } 50% { opacity: 0; transform: rotate(560deg); } 100% { opacity: 0; transform: rotate(560deg); } }

/* The answer of a failed connection does not wait for the loop. */
.cn[data-state="failed"] .cn-result { opacity: 1; transform: none; animation: none; }
.cn[data-state="failed"] .cn-flow { opacity: 0.3; }

/* The sheet changes with the drawing. */
.cn-layers { display: grid; }
.wf-sheet:has(> .cn-layers) { align-content: stretch; }
.cn-before, .cn-after { display: flex; flex-direction: column; grid-area: 1 / 1; gap: 12px; }
.cn-before { animation-name: cn-before; }
.cn-after { animation-name: cn-after; }
@keyframes cn-before { 0%, 27% { opacity: 1; } 30%, 50% { opacity: 0.45; } 54%, 96% { opacity: 0; } 100% { opacity: 1; } }
@keyframes cn-after { 0%, 53% { opacity: 0; transform: translateY(8px); } 60%, 95% { opacity: 1; transform: none; } 98%, 100% { opacity: 0; } }

.cn-shelf { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 22px 8px; padding: 26px 12px 20px; margin-block-end: 14px; color: white; text-align: center; background: linear-gradient(160deg, var(--wf-panel-from), var(--wf-panel-to)); border-radius: 18px; }
.cn-shelf small { display: block; margin-block-start: 8px; font-size: 13px; color: white; }

@media (prefers-reduced-motion: reduce) {
  .cn[data-state="live"] { --at: -4.4s; --play: paused; }
  .cn-before { opacity: 0; animation: none; }
  .cn-after { animation: none; }
}
`;
