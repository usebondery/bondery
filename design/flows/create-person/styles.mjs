import { styles as photoStyles } from "../photo/styles.mjs";

const PLUM = "#9c36b5";
const RED = "#e03131";

export const styles = `${photoStyles}
.create-over-keys { display: none; }
.create-over-keys ~ .wf-modal { inset-block-end: 290px; padding-block-end: 16px; }
.wf-field em { font-style: normal; color: ${RED}; }
.create-number-keys span { inline-size: 118px; font-size: 20px; }
.create-hint { overflow: hidden; color: var(--wf-dimmed); text-overflow: ellipsis; white-space: nowrap; }
.create-caret { inline-size: 2px; block-size: 22px; margin-inline-start: -8px; background: var(--wf-primary); }
.create-name { display: flex; gap: 14px; align-items: center; }
.create-name .wf-field { flex: 1; min-inline-size: 0; }
.create-face { position: relative; flex: none; inline-size: 72px; block-size: 72px; }
.create-face > i { display: grid; place-items: center; inline-size: 100%; block-size: 100%; font-size: 26px; font-style: normal; font-weight: 600; color: ${PLUM}; background: color-mix(in srgb, ${PLUM} 16%, var(--wf-body)); border-radius: 50%; }
.wf-screen[data-theme="dark"] .create-face > i { color: #e599f7; }
.create-face[data-state="empty"] > i { color: var(--wf-dimmed); background: var(--wf-muted); border: 1px dashed var(--wf-dimmed); }
.create-face[data-state="photo"] > i { background: url(wf-image:photo/ada-lovelace.jpg) 50% 12% / 100%; }
.create-face > span { position: absolute; inset-block-end: -3px; inset-inline-end: -3px; display: grid; place-items: center; inline-size: 28px; block-size: 28px; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 50%; box-shadow: 0 1px 4px rgb(0 0 0 / 18%); }
.create-detail .wf-input { padding-inline-end: 6px; }
.create-lead { display: flex; flex: none; gap: 4px; align-items: center; align-self: stretch; padding-inline-end: 10px; border-inline-end: 1px solid var(--wf-border); }
.create-remove { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; margin-inline-start: auto; color: var(--wf-dimmed); }
.create-wrong .wf-input { border-color: ${RED}; }
.wf-screen .create-error { margin-block-start: 6px; font-size: 14px; color: ${RED}; }
.create-add { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.create-add span { display: flex; gap: 7px; align-items: center; justify-content: center; min-block-size: 44px; font-size: 15px; font-weight: 500; color: var(--wf-accent); white-space: nowrap; background: color-mix(in srgb, var(--wf-primary) 9%, var(--wf-body)); border-radius: 12px; }
.create-footer { display: grid; gap: 12px; }
.create-footer .wf-button { min-block-size: 44px; border-radius: 32px; }
.create-more { display: flex; gap: 10px; align-items: center; font-size: 15px; }
.create-more i { inline-size: 38px; block-size: 22px; background: var(--wf-border); border-radius: 99px; }
.create-more i::before { display: block; inline-size: 16px; block-size: 16px; margin: 3px; content: ""; background: white; border-radius: 50%; }
.create-more[data-on] i { background: var(--wf-primary); }
.create-more[data-on] i::before { margin-inline-start: 19px; }
.create-locked { display: grid; gap: 16px; opacity: 0.5; }
.create-problem { display: flex; gap: 10px; align-items: center; font-size: 15px; color: ${RED}; }
.wf-screen[data-theme="dark"] .create-problem { color: #ff8787; }
.create-added .wf-toast-icon { background: #40c057; }
.create-added u { display: block; margin-block-start: 6px; font-weight: 600; color: var(--wf-accent); text-decoration: none; }
.create-dialog { display: grid; gap: 18px; }
.create-dialog-footer { display: flex; gap: 10px; align-items: center; }
.create-dialog-footer .create-more { margin-inline-end: auto; }
.create-dialog-footer .wf-button { min-block-size: 42px; }
`;
