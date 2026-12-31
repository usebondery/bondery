import { readFileSync } from "node:fs";

const BRANDS_DIR = new URL("../../../packages/branding/src/assets/brands/", import.meta.url);
const PEOPLE = [
  ["AL", "Ada Lovelace"],
  ["AT", "Alan Turing"],
  ["GH", "Grace Hopper"],
];

function appMark(name) {
  const svg = readFileSync(new URL(`${name}.svg`, BRANDS_DIR)).toString("base64");
  return `<img class="carddav-app" alt="" src="data:image/svg+xml;base64,${svg}">`;
}

const NODE = '<span class="carddav-node"><i></i></span>';
const APP_ROW = `<div class="carddav-apps">${appMark("samsung")}${appMark("ios-contacts")}${NODE}${appMark("google-contacts")}${appMark("thunderbird")}</div>`;

const face = (initials) => `<span class="carddav-face">${initials}</span>`;
const layer = (name, ...parts) =>
  `<div class="story-layer" data-layer="${name}">${parts.join("")}</div>`;

/**
 * The logos, the sync, the call and the message, in one picture. One phone stays on the stage
 * from the sync to the message, so the steps read as one story.
 *
 * `step`: `apps`, `sync`, `number`, `call`, `message`, or `live` for all of them in a row.
 */
export function drawStory(kit, step = "call") {
  const rows = PEOPLE.map(([initials, name]) => `<p>${face(initials)}${name}</p>`);
  const answer = ["decline", "accept"].map(
    (name) => `<i data-call="${name}">${kit.icon("PhoneFilled", { size: 16 })}</i>`,
  );
  return `<div class="story" data-step="${step}">
    ${layer("apps", APP_ROW)}
    ${layer("source", NODE, '<span class="story-line"><i></i></span>')}
    <div class="story-phone">
      ${layer("sync", ...rows)}
      ${layer("ring", '<span class="story-caller"><span class="carddav-face story-unknown">', kit.icon("User", { size: 20 }), `</span>${face("AL")}</span>`, '<span class="story-caller"><strong class="story-unknown">020 7946 0815</strong><strong>Ada Lovelace</strong></span><small>Incoming call</small>', `<span class="carddav-answer">${answer.join("")}</span>`)}
      ${layer("message", "<time>18:42</time>", `<div class="story-banner">${face("AL")}<div><strong>Ada Lovelace</strong><small>Dinner at 7?</small></div></div>`)}
    </div>
  </div>`;
}

/** The loop is 12 seconds: 20% apps, 22% sync, 28% call, 30% message. */
export const storyStyles = `
.story { position: relative; block-size: 196px; overflow: hidden; border-block-end: 1px solid var(--wf-border); }
.story small { min-block-size: 0; font-size: 12px; color: var(--wf-dimmed); }
.story strong { font-size: 15px; font-weight: 600; }
.story-layer { position: absolute; inset: 0; opacity: 0; }
.story-layer[data-layer="apps"] { display: grid; align-content: center; }
.story-layer[data-layer="source"] { inset-inline: calc(50% - 136px) auto; display: flex; align-items: center; }
.story .story-layer[data-layer="source"] .carddav-node { inline-size: 56px; block-size: 56px; border-radius: 15px; }
.story-layer[data-layer="source"] .carddav-node i { inline-size: 33px; block-size: 33px; }
.story-line { position: relative; inline-size: 40px; border-block-start: 1.5px solid var(--wf-border); }
.story-line i { position: absolute; inset-block-start: -5px; inset-inline-start: 16px; inline-size: 8px; block-size: 8px; background: var(--wf-primary); border-radius: 50%; }
.story-phone { position: absolute; inset-block: 14px -30px; inset-inline-start: calc(50% - 88px); inline-size: 176px; overflow: hidden; background: var(--wf-body); border: 1.5px solid var(--wf-text); border-radius: 26px; opacity: 0; }
.story-phone .carddav-face { inline-size: 32px; block-size: 32px; font-size: 12px; }
.story-layer[data-layer="sync"] { display: grid; gap: 12px; align-content: start; padding: 22px 16px; }
.story-layer[data-layer="sync"] p { display: flex; gap: 10px; align-items: center; font-size: 13px; font-weight: 500; color: var(--wf-text); white-space: nowrap; }
.story-layer[data-layer="ring"] { display: grid; justify-items: center; align-content: start; padding-block-start: 20px; }
.story-caller { display: grid; place-items: center; }
.story-caller > * { grid-area: 1 / 1; }
.story-caller strong { margin-block-start: 8px; }
.story-layer[data-layer="ring"] .carddav-face { inline-size: 44px; block-size: 44px; font-size: 15px; }
.story-layer[data-layer="ring"] .carddav-face.story-unknown { color: var(--wf-dimmed); background: var(--wf-muted); }
.story-caller > .story-unknown { opacity: 0; }
.story-layer[data-layer="message"] { display: grid; gap: 14px; justify-items: center; align-content: start; padding: 24px 10px; }
.story time { font-size: 30px; font-weight: 500; line-height: 1.2; }
.story-banner { display: flex; gap: 10px; align-items: center; inline-size: 100%; padding: 10px; background: var(--wf-muted); border-radius: 14px; }
.story-banner > div { display: grid; }
.story-banner strong { font-size: 13px; }

.story[data-step="apps"] [data-layer="apps"],
.story[data-step="sync"] :is([data-layer="source"], .story-phone, [data-layer="sync"]),
.story:is([data-step="number"], [data-step="call"]) :is(.story-phone, [data-layer="ring"]),
.story[data-step="number"] .story-unknown,
.story[data-step="message"] :is(.story-phone, [data-layer="message"]) { opacity: 1; }
.story[data-step="number"] .story-caller > :not(.story-unknown) { opacity: 0; }
.story[data-step="sync"] .story-phone { translate: 48px 0; }

.story[data-step="live"] :is(.story-layer, .story-phone, .story-line i, p, .story-caller > *, .story-banner) { animation-duration: 12s; animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); animation-iteration-count: infinite; animation-fill-mode: both; }
.story[data-step="live"] [data-layer="apps"] { animation-name: story-apps; }
.story[data-step="live"] [data-layer="source"] { animation-name: story-source; }
.story[data-step="live"] .story-phone { animation-name: story-phone; }
.story[data-step="live"] [data-layer="sync"] { animation-name: story-sync; }
.story[data-step="live"] .story-line i { animation-name: story-dot; }
.story[data-step="live"] p { animation-name: story-row; }
.story[data-step="live"] p:nth-child(2) { animation-delay: 0.15s; }
.story[data-step="live"] p:nth-child(3) { animation-delay: 0.3s; }
.story[data-step="live"] [data-layer="ring"] { animation-name: story-ring; }
.story[data-step="live"] .story-caller > .story-unknown { animation-name: story-number; }
.story[data-step="live"] .story-caller > :not(.story-unknown) { animation-name: story-name; }
.story[data-step="live"] [data-layer="message"] { animation-name: story-message; }
.story[data-step="live"] .story-banner { animation-name: story-banner; }
@keyframes story-apps { 0%, 17% { opacity: 1; scale: 1; } 20%, 97% { opacity: 0; scale: 0.94; } 100% { opacity: 1; scale: 1; } }
@keyframes story-source { 0%, 19% { opacity: 0; } 23%, 39% { opacity: 1; translate: 0 0; } 43%, 100% { opacity: 0; translate: -24px 0; } }
@keyframes story-phone { 0%, 19% { opacity: 0; translate: 48px 40px; } 24%, 39% { opacity: 1; translate: 48px 0; } 44%, 97% { opacity: 1; translate: 0 0; } 100% { opacity: 0; translate: 0 0; } }
@keyframes story-sync { 0%, 22% { opacity: 0; } 23%, 39% { opacity: 1; } 42%, 100% { opacity: 0; } }
@keyframes story-dot { 0%, 23% { opacity: 0; translate: -16px 0; } 24% { opacity: 1; translate: -16px 0; } 29% { opacity: 1; translate: 16px 0; } 30%, 100% { opacity: 0; translate: 16px 0; } }
@keyframes story-row { 0%, 28% { opacity: 0; translate: -10px 0; } 32%, 100% { opacity: 1; translate: 0 0; } }
@keyframes story-ring { 0%, 42% { opacity: 0; } 45%, 68% { opacity: 1; } 71%, 100% { opacity: 0; } }
@keyframes story-number { 0%, 52% { opacity: 1; } 55%, 100% { opacity: 0; } }
@keyframes story-name { 0%, 52% { opacity: 0; } 55%, 100% { opacity: 1; } }
@keyframes story-message { 0%, 71% { opacity: 0; } 74%, 97% { opacity: 1; } 100% { opacity: 0; } }
@keyframes story-banner { 0%, 76% { opacity: 0; translate: 0 -14px; } 80%, 100% { opacity: 1; translate: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .story[data-step="live"] * { animation: none !important; }
  .story[data-step="live"] :is(.story-phone, [data-layer="ring"]) { opacity: 1; }
}
`;
