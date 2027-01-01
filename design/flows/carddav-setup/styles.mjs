import { storyStyles } from "./story.mjs";

export const styles = `
.carddav-page { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 40px 20px; background: color-mix(in srgb, black 42%, var(--wf-body)); }
.carddav-dialog { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; inline-size: 440px; max-inline-size: 100%; padding: 20px; background: var(--wf-body); border-radius: 16px; }
.carddav-dialog .wf-modal-title { font-size: 18px; }
.carddav-footer { display: flex; gap: 10px; justify-content: flex-end; }
.carddav-footer .wf-button { min-block-size: 40px; padding-inline: 20px; }

.carddav-node { display: grid; flex: none; place-items: center; inline-size: 72px; block-size: 72px; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 18px; }
.carddav-node i { inline-size: 42px; block-size: 42px; background: var(--wf-bondery) center / contain no-repeat; }

.carddav-text { display: grid; gap: 8px; text-align: center; }
.carddav-text h4 { font-size: 22px; font-weight: 600; text-wrap: balance; }
.carddav-text p { font-size: 15px; line-height: 1.5; text-wrap: balance; }
.carddav-text .carddav-warning { margin-block-start: 8px; font-size: 13px; }
.wf-phone .wf-modal { gap: 24px; }

.carddav-face { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; font-size: 15px; font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 14%, var(--wf-body)); border-radius: 50%; }

.carddav-answer { display: flex; gap: 44px; margin-block-start: 16px; }
.carddav-answer i { display: grid; place-items: center; inline-size: 38px; block-size: 38px; color: white; border-radius: 50%; }
.carddav-answer [data-call="decline"] { background: rgb(224 49 49); rotate: 135deg; }
.carddav-answer [data-call="accept"] { background: rgb(47 158 68); }
.carddav-apps { display: flex; gap: 14px; align-items: center; justify-content: center; padding-block: 20px 12px; }
.carddav-apps .carddav-node { z-index: 1; }
.carddav-app { flex: none; inline-size: 44px; block-size: 44px; object-fit: contain; }
.carddav-app:is(:first-child, :last-child) { inline-size: 36px; block-size: 36px; }
.wf-phone[style*="320px"] .carddav-apps { gap: 10px; }
${storyStyles}`;
