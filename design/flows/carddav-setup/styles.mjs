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

.carddav-visual:is([data-step="fromPhone"], [data-step="toPhone"]) .carddav-line i { opacity: 1; }
.carddav-visual[data-step="fromPhone"] .carddav-line i { translate: -22px 0; }
.carddav-visual[data-step="toPhone"] .carddav-line i { translate: 22px 0; }
.carddav-visual[data-step="live"] .carddav-line i { animation: carddav-dot 6s ease-in-out infinite; }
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
  .carddav-visual[data-step="live"] .carddav-line i { animation: none; }
}

.carddav-text { display: grid; gap: 8px; text-align: center; }
.carddav-text h4 { font-size: 22px; font-weight: 600; text-wrap: balance; }
.carddav-text p { font-size: 15px; line-height: 1.5; text-wrap: balance; }
.carddav-text .carddav-warning { margin-block-start: 8px; font-size: 13px; }
.wf-phone .wf-modal { gap: 24px; }
`;
