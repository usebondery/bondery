const PLUM = "#9c36b5";

export const styles = `
.person-small, .person-fact p, .person-touch p, .person-event p, .person-duplicate p { font-size: 14px; }
.person-face { display: grid; flex: none; place-items: center; inline-size: var(--face); block-size: var(--face); font-size: calc(var(--face) * 0.36); font-weight: 600; color: ${PLUM}; background: color-mix(in srgb, ${PLUM} 16%, var(--wf-body)); border-radius: 50%; }
.wf-screen[data-theme="dark"] .person-face { color: #e599f7; }
.person-identity { display: grid; gap: 4px; justify-items: center; text-align: center; }
.person-identity h4 { margin-block-start: 8px; font-size: 26px; text-wrap: balance; }
.person-identity h4 svg { display: inline; margin-inline-start: 8px; color: var(--wf-dimmed); }
.person-channels { display: grid; grid-template-columns: repeat(4, minmax(0, 68px)); gap: 10px 8px; justify-content: center; margin-block-start: 12px; font-size: 13px; }
.person-channels div { display: grid; gap: 5px; justify-items: center; }
.person-channels span { display: grid; place-items: center; inline-size: 48px; block-size: 48px; color: var(--wf-tile); background: color-mix(in srgb, var(--wf-tile) 13%, var(--wf-body)); border-radius: 14px; }
.person-touch, .person-duplicate, .person-event { display: flex; gap: 14px; align-items: center; padding: 12px 16px; border: 1px solid var(--wf-border); border-radius: 14px; }
.person-touch > div, .person-fact > div, .person-duplicate > div, .person-event > div:not(.wf-avatars) { flex: 1; min-inline-size: 0; }
.person-touch :is([data-state="today"], [data-state="late"]) { font-weight: 600; }
:is(.person-side, [style*="320px"]) .person-touch .wf-tile { display: none; }
.person-touch [data-state="today"] { color: var(--wf-accent); }
.person-touch [data-state="late"] { color: #e03131; }
.wf-screen[data-theme="dark"] .person-touch [data-state="late"] { color: #ff8787; }
.person-duplicate { padding-block: 8px; }
.person-duplicate > svg { color: #f08c00; }
.person-duplicate > span { font-weight: 600; color: var(--wf-accent); }
.person-group { display: grid; gap: 8px; }
.person-head { display: flex; gap: 10px; align-items: center; justify-content: space-between; min-block-size: 28px; }
.person-head span { display: flex; gap: 5px; align-items: center; font-size: 15px; font-weight: 500; color: var(--wf-accent); }
.wf-screen .person-note { color: var(--wf-text); }
.person-tabs { display: grid; flex: none; grid-template-columns: 1fr 1fr; border-block-end: 1px solid var(--wf-border); }
.person-tabs span { padding: 12px; font-weight: 500; color: var(--wf-dimmed); text-align: center; border-block-end: 3px solid transparent; }
.person-tabs [data-active] { color: var(--wf-accent); border-color: var(--wf-primary); }
.person-fact { display: flex; gap: 14px; align-items: center; min-block-size: 64px; padding: 8px 16px; }
.person-fact + .person-fact, .person-add { border-block-start: 1px solid var(--wf-border); }
.person-emoji { display: grid; flex: none; place-items: center; inline-size: 28px; font-size: 22px; }
.person-dots { color: var(--wf-dimmed); }
.person-end { margin-inline-start: auto; color: var(--wf-dimmed); }
.person-add { display: flex; gap: 14px; align-items: center; min-block-size: 46px; padding-inline: 16px; }
.person-add u { margin-inline-start: auto; font-weight: 500; color: var(--wf-accent); text-decoration: none; }
.person-timeline, .person-list, .person-choices { display: grid; gap: 12px; }
.person-timeline > p { font-size: 14px; }
.person-pills { display: flex; flex-wrap: wrap; gap: 8px; }
.person-pills span { padding: 6px 14px; font-weight: 500; background: color-mix(in srgb, var(--tag) 14%, var(--wf-body)); border: 1px solid color-mix(in srgb, var(--tag) 40%, var(--wf-body)); border-radius: 99px; }
.person-map { display: grid; place-items: center; block-size: 150px; color: var(--wf-primary); background: linear-gradient(25deg, transparent 47%, var(--wf-body) 47% 52%, transparent 52%), linear-gradient(115deg, transparent 30%, var(--wf-body) 30% 34%, transparent 34% 68%, var(--wf-body) 68% 71%, transparent 71%), color-mix(in srgb, #40c057 16%, var(--wf-muted)); }
.person-bar { position: absolute; inset-block-end: 20px; inset-inline-start: 50%; display: flex; block-size: 60px; padding-inline: 8px; background: var(--wf-surface); border-radius: 99px; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); translate: -50%; }
[style*="320px"] .person-bar { inset-inline: auto 16px; translate: none; }
.person-bar span { display: grid; place-items: center; inline-size: 48px; }
.wf-screen .person-none { padding-block: 28px; text-align: center; }
.person-choices { gap: 6px; }
.person-choices .wf-option { padding-block: 11px; }
.person-check { display: flex; gap: 10px; align-items: center; }
.person-check svg { color: var(--wf-primary); }
.person-actions div { display: flex; gap: 14px; align-items: center; min-block-size: 48px; }
.person-actions [data-tone="danger"] { color: #e03131; }
.person-toolbar { display: flex; flex-wrap: wrap; }
.person-toolbar span { display: grid; flex: 1 0 44px; place-items: center; block-size: 44px; }
.person-tools .person-toolbar { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
.person-tools .person-toolbar span { block-size: 52px; background: var(--wf-muted); border-radius: 12px; }
.person-over-keys { position: absolute; inset-block-end: 290px; inset-inline: 0; background: var(--wf-surface); border-block-start: 1px solid var(--wf-border); }
.person-editor-head { display: flex; gap: 10px; align-items: center; padding: 18px 16px; border-block-end: 1px solid var(--wf-border); }
.person-editor-head b { font-size: 20px; }
.person-done { margin-inline-start: auto; font-weight: 600; color: var(--wf-accent); }
.person-editor { display: grid; gap: 12px; padding: 18px 16px; font-size: 17px; }
.wf-screen .person-editor p { color: var(--wf-text); }
.person-editor i { display: inline-block; inline-size: 2px; block-size: 20px; margin-inline-start: 2px; vertical-align: -4px; background: var(--wf-primary); }
.person-skeleton { display: grid; gap: 14px; justify-items: center; }
.person-skeleton i { inline-size: 100%; block-size: 16px; background: var(--wf-muted); border-radius: 8px; }
.person-skeleton [data-part="face"] { inline-size: 96px; block-size: 96px; border-radius: 50%; }
.person-skeleton [data-part="name"] { inline-size: 200px; block-size: 28px; }
.person-skeleton [data-part="line"] { inline-size: 160px; }
.person-skeleton [data-part="tiles"] { inline-size: 280px; block-size: 70px; border-radius: 14px; }
.person-skeleton [data-part="card"] { block-size: 86px; border-radius: 14px; }
.person-skeleton [data-part="tabs"] { block-size: 46px; }
.person-app { display: flex; zoom: 0.88; }
.person-narrow { zoom: 1.12; }
.person-nav { display: grid; flex: none; gap: 6px; align-content: start; inline-size: 280px; padding: 24px 16px; border-inline-end: 1px solid var(--wf-border); }
.person-nav strong { padding: 0 14px 16px; font-size: 20px; }
.person-nav div { display: flex; gap: 14px; align-items: center; padding: 11px 14px; border-radius: 10px; }
.person-nav [data-active] { color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); }
.person-page { display: grid; flex: 1; gap: 22px; align-content: start; min-inline-size: 0; padding: 32px 48px; }
.person-header { display: flex; gap: 14px; align-items: center; }
.person-columns { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 24px; align-items: start; }
.person-side, .person-main { display: grid; gap: 22px; }
.person-beside .person-identity { grid-template-columns: auto 1fr; gap: 2px 20px; justify-items: start; text-align: start; }
.person-beside .person-face { grid-row: span 4; align-self: center; }
.person-inplace { border: 1px solid var(--wf-primary); border-radius: 12px; }
.person-inplace .person-toolbar { border-block-end: 1px solid var(--wf-border); }
.person-inplace .person-toolbar span { flex: 0 0 36px; block-size: 38px; }
.person-menu { inline-size: 220px; padding: 6px 14px; margin: 8px 0 0 auto; border: 1px solid var(--wf-border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 12%); }
.person-menu .person-actions div { min-block-size: 40px; }
.person-dialog { display: grid; gap: 18px; }
.person-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.person-footer { display: grid; grid-template-columns: 1fr 110px 110px; gap: 10px; }
@media (max-width: 620px) {
  .person-page { padding: 24px 16px; }
  .person-columns { grid-template-columns: minmax(0, 1fr); }
}
`;
