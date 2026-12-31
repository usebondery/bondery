import { styles as personStyles } from "../person/styles.mjs";

const PLUM = "#9c36b5";
const PHOTO = "url(wf-image:photo/ada-lovelace.jpg)";

export const styles = `${personStyles}
.photo-flow { display: grid; gap: 10px; }
.photo-flow p { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0; }
.photo-flow b { inline-size: 64px; }
.photo-flow span { padding: 4px 12px; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 99px; }
.photo-flow i { font-style: normal; opacity: 0.6; }
.photo-face { position: relative; display: block; flex: none; inline-size: var(--face); block-size: var(--face); }
.photo-face > i { display: grid; place-items: center; inline-size: 100%; block-size: 100%; font-size: calc(var(--face) * 0.36); font-style: normal; font-weight: 600; color: ${PLUM}; background: color-mix(in srgb, ${PLUM} 16%, var(--wf-body)); border-radius: 50%; }
.wf-screen[data-theme="dark"] .photo-face > i { color: #e599f7; }
.photo-face[data-state="photo"] > i { background: ${PHOTO} 50% 12% / 100%; }
.photo-face[data-state="new"] > i { background: ${PHOTO} 50% 14% / 150%; }
.photo-badge { position: absolute; inset-block-end: -2px; inset-inline-end: -2px; display: grid; place-items: center; inline-size: 32px; block-size: 32px; color: var(--wf-text); background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 50%; box-shadow: 0 1px 4px rgb(0 0 0 / 18%); }
.photo-identity { display: grid; gap: 4px; justify-items: center; text-align: center; }
.photo-identity h4 { margin-block-start: 8px; font-size: 26px; }
.photo-preview { display: grid; justify-items: center; }
.photo-actions .person-actions div { min-block-size: 56px; padding-inline: 16px; }
.photo-actions .person-actions div + div { border-block-start: 1px solid var(--wf-border); }
.photo-cropper { display: grid; gap: 12px; }
.photo-viewport { display: grid; place-items: center; overflow: hidden; aspect-ratio: 1; background: ${PHOTO} 50% 14% / 135%; border-radius: 14px; }
.photo-viewport i { inline-size: 90%; aspect-ratio: 1; border: 2px solid white; border-radius: 50%; box-shadow: 0 0 0 400px rgb(0 0 0 / 55%); }
.photo-viewport[data-locked] { opacity: 0.6; }
.photo-controls { display: flex; gap: 12px; align-items: center; color: var(--wf-dimmed); }
.photo-slider { position: relative; flex: 1; block-size: 6px; background: linear-gradient(to right, var(--wf-primary) var(--zoom), var(--wf-border) var(--zoom)); border-radius: 99px; }
.photo-slider i { position: absolute; inset-block-start: -9px; inset-inline-start: calc(var(--zoom) - 12px); inline-size: 24px; block-size: 24px; background: white; border: 5px solid var(--wf-primary); border-radius: 50%; }
.photo-rotate { display: grid; place-items: center; inline-size: 44px; block-size: 44px; color: var(--wf-text); border: 1px solid var(--wf-border); border-radius: 12px; }
.photo-error { display: flex; gap: 10px; align-items: center; font-size: 15px; color: #e03131; }
.wf-screen[data-theme="dark"] .photo-error { color: #ff8787; }
.photo-no-close ~ .wf-modal .wf-modal-title svg:last-child { visibility: hidden; }
.photo-beside { display: flex; gap: 22px; align-items: center; }
.photo-menu { inline-size: 230px; padding: 6px 14px; margin-block-start: 10px; border: 1px solid var(--wf-border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 12%); }
.photo-menu .person-actions div { min-block-size: 40px; }
.photo-menu hr { margin: 4px -14px; border: 0; border-block-start: 1px solid var(--wf-border); }
.photo-dialog { display: grid; gap: 18px; inline-size: 440px; max-inline-size: 100%; margin-inline: auto; }
.photo-footer { display: grid; grid-template-columns: 110px 150px; gap: 10px; justify-content: end; }
.photo-drop { position: relative; }
.photo-drop > span:last-child { position: absolute; inset: 0; display: grid; place-items: center; color: white; background: color-mix(in srgb, var(--wf-primary) 72%, transparent); border-radius: 50%; outline: 3px dashed var(--wf-primary); outline-offset: 5px; }
`;
