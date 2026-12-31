import { storyStyles } from "./story.mjs";

export const styles = `
.carddav-page { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 40px 20px; background: color-mix(in srgb, black 42%, var(--wf-body)); }
.carddav-dialog { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; inline-size: 440px; max-inline-size: 100%; padding: 20px; background: var(--wf-body); border-radius: 16px; }
.carddav-dialog .wf-modal-title { font-size: 18px; }
.carddav-footer { display: flex; gap: 10px; justify-content: flex-end; }
.carddav-footer .wf-button { min-block-size: 40px; padding-inline: 20px; }

.carddav-visual { display: flex; align-items: center; justify-content: center; padding-block: 12px 4px; }
.carddav-node { display: grid; flex: none; place-items: center; inline-size: 72px; block-size: 72px; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 18px; }
.carddav-node i { inline-size: 42px; block-size: 42px; background: var(--wf-bondery) center / contain no-repeat; }
.carddav-line { position: relative; flex: none; inline-size: 88px; border-block-start: 1.5px solid var(--wf-border); }
.carddav-line i { position: absolute; inset-block-start: -6px; inset-inline-start: 39px; inline-size: 10px; block-size: 10px; background: var(--wf-primary); border-radius: 50%; opacity: 0; }
.carddav-phone { display: grid; flex: none; gap: 13px; align-content: center; inline-size: 80px; block-size: 136px; padding: 12px; background: var(--wf-body); border: 1.5px solid var(--wf-text); border-radius: 18px; }
.carddav-phone span { position: relative; display: flex; gap: 7px; align-items: center; }
.carddav-phone i { flex: none; inline-size: 16px; block-size: 16px; background: var(--wf-border); border-radius: 50%; }
.carddav-phone b { flex: 1; block-size: 5px; background: var(--wf-border); border-radius: 9px; }
.carddav-phone [data-person="second"] :is(i, b) { background: var(--wf-primary); }

.carddav-visual[data-live] .carddav-line i { animation: carddav-dot 6s ease-in-out infinite; }
@keyframes carddav-dot {
  0%, 8% { opacity: 0; translate: 39px 0; }
  12% { opacity: 1; translate: 34px 0; }
  28% { opacity: 1; translate: -34px 0; }
  32%, 58% { opacity: 0; translate: -39px 0; }
  62% { opacity: 1; translate: -34px 0; }
  78% { opacity: 1; translate: 34px 0; }
  82%, 100% { opacity: 0; translate: 39px 0; }
}
@media (prefers-reduced-motion: reduce) {
  .carddav-visual[data-live] .carddav-line i { animation: none; }
}

.carddav-text { display: grid; gap: 8px; text-align: center; }
.carddav-text h4 { font-size: 22px; font-weight: 600; text-wrap: balance; }
.carddav-text p { font-size: 15px; line-height: 1.5; text-wrap: balance; }
.carddav-text .carddav-warning { margin-block-start: 8px; font-size: 13px; }
.wf-phone .wf-modal { gap: 24px; }

.carddav-face { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; font-size: 15px; font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 14%, var(--wf-body)); border-radius: 50%; }
:is(.carddav-card, .carddav-call) small { min-block-size: 0; }
.carddav-twins { display: grid; grid-template-columns: repeat(2, minmax(0, 168px)); gap: 12px; justify-content: center; padding-block-start: 4px; }
.carddav-card { display: grid; justify-items: center; padding: 12px 8px 16px; border: 1px solid var(--wf-border); border-radius: 16px; }
.carddav-card small { display: flex; gap: 6px; align-items: center; margin-block-end: 14px; font-size: 12px; color: var(--wf-dimmed); }
.carddav-mark { inline-size: 16px; block-size: 16px; background: var(--wf-bondery) center / contain no-repeat; }
img.carddav-mark { background: none; }
.carddav-card strong { margin-block-start: 10px; font-size: 14px; font-weight: 600; }
.carddav-number { display: grid; font-size: 13px; font-variant-numeric: tabular-nums; }
.carddav-number > * { grid-area: 1 / 1; font-style: normal; }
.carddav-number i { color: var(--wf-dimmed); opacity: 0; }
.carddav-number em { font-weight: 500; color: var(--wf-accent); }
.carddav-twins[data-live] .carddav-number i { animation: carddav-old 6s ease-in-out infinite; }
.carddav-twins[data-live] .carddav-number em { animation: carddav-new 6s ease-in-out infinite; }
.carddav-twins[data-live] [data-side="bondery"] .carddav-number > * { animation-delay: 0.7s; animation-fill-mode: backwards; }
@keyframes carddav-old { 0%, 18% { opacity: 1; } 24%, 94% { opacity: 0; } 100% { opacity: 1; } }
@keyframes carddav-new { 0%, 18% { opacity: 0; } 24%, 94% { opacity: 1; } 100% { opacity: 0; } }

.carddav-stage { display: grid; justify-items: center; block-size: 208px; padding-block-start: 28px; margin-inline: -20px; overflow: hidden; background: var(--wf-muted); border-block: 1px solid var(--wf-border); }
.wf-modal .carddav-stage { margin-inline: -16px; }
.carddav-call { display: grid; justify-items: center; align-content: start; inline-size: 208px; block-size: 179px; padding: 22px 20px 0; background: var(--wf-body); border: 1.5px solid var(--wf-text); border-block-end: 0; border-radius: 30px 30px 0 0; }
.carddav-call strong { margin-block-start: 8px; font-size: 16px; font-weight: 600; }
.carddav-call small { font-size: 12px; color: var(--wf-dimmed); }
.carddav-answer { display: flex; gap: 44px; margin-block-start: 16px; }
.carddav-answer i { display: grid; place-items: center; inline-size: 38px; block-size: 38px; color: white; border-radius: 50%; }
.carddav-answer [data-call="decline"] { background: rgb(224 49 49); rotate: 135deg; }
.carddav-answer [data-call="accept"] { background: rgb(47 158 68); }
.carddav-stage[data-live] .carddav-call { animation: carddav-rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
@keyframes carddav-rise { from { translate: 0 32px; } }
.carddav-apps { display: flex; gap: 14px; align-items: center; justify-content: center; padding-block: 20px 12px; }
.carddav-apps .carddav-node { z-index: 1; }
.carddav-app { flex: none; inline-size: 44px; block-size: 44px; object-fit: contain; }
.carddav-app:is(:first-child, :last-child) { inline-size: 36px; block-size: 36px; }
.wf-phone[style*="320px"] .carddav-apps { gap: 10px; }
.carddav-apps[data-live] .carddav-app { --from: 72px; animation: carddav-spread 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.carddav-apps[data-live] .carddav-app:is(:first-child, :last-child) { --from: 122px; }
.carddav-apps[data-live] .carddav-node ~ .carddav-app { animation-name: carddav-spread-back; }
@keyframes carddav-spread { from { opacity: 0; translate: var(--from) 0; } }
@keyframes carddav-spread-back { from { opacity: 0; translate: calc(-1 * var(--from)) 0; } }
@media (prefers-reduced-motion: reduce) {
  :is(.carddav-apps, .carddav-twins, .carddav-stage)[data-live] * { animation: none !important; }
}
${storyStyles}`;
