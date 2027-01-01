export const styles = `
.labels-stack { display: grid; gap: 24px; }
.labels-section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-inline-size: 0; }
.wf-content:has(> .labels-section) { grid-template-columns: minmax(0, 1fr); }
.wf-content > .labels-section + .labels-section { margin-block-start: 8px; }
.labels-section > :empty { display: none; }
.labels-head { display: grid; gap: 10px; }
.labels-head > b { font-size: 18px; }
.labels-head[data-edit] { display: flex; align-items: center; justify-content: space-between; }
.labels-section:has(> .labels-head[data-edit]) { gap: 6px; }
.labels-edit { display: flex; gap: 6px; align-items: center; min-block-size: 44px; padding-inline-start: 16px; font-weight: 500; color: var(--wf-accent); }
.wf-phone [data-edit] > .wf-stack, .wf-desktop .labels-edit { display: none; }
.labels-head .wf-button { min-block-size: 44px; padding-block: 6px; }
.labels-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.labels-chips > i { block-size: 44px; background: var(--wf-muted); border-radius: 12px; }
.labels-group, .labels-tag { display: flex; gap: 9px; align-items: center; max-inline-size: 100%; min-block-size: 44px; padding-inline: 14px; border: 1px solid var(--wf-border); }
.labels-group { background: color-mix(in srgb, var(--tag) 15%, var(--wf-body)); border-color: transparent; border-radius: 12px; }
.labels-tag { border-radius: 99px; }
.labels-chips b { overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.labels-more { font-weight: 500; color: var(--wf-accent); border-color: transparent; }
.labels-under { display: grid; justify-items: center; margin-block-start: 14px; }
.labels-under .labels-chips { justify-content: center; }
.labels-tiles { display: grid; gap: 8px; }
.labels-tile { display: flex; gap: 14px; align-items: center; min-block-size: 64px; padding-inline: 16px; background: color-mix(in srgb, var(--tag) 15%, var(--wf-body)); border-radius: 14px; }
.labels-tile > span { font-size: 24px; }
.labels-tile > div { flex: 1; }
.labels-tile p { font-size: 14px; }
.labels-tabs { display: grid; flex: none; grid-template-columns: repeat(3, 1fr); border-block-end: 1px solid var(--wf-border); }
.labels-tabs span { padding: 12px 6px; font-weight: 500; color: var(--wf-dimmed); text-align: center; border-block-end: 3px solid transparent; }
.labels-tabs [data-active] { color: var(--wf-accent); border-color: var(--wf-primary); }
.labels-row { display: flex; gap: 12px; align-items: center; min-block-size: 52px; padding-inline-start: 8px; border-radius: 10px; }
.labels-row[data-active] { background: var(--wf-muted); }
.labels-row > b { flex: 1; min-inline-size: 0; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.labels-row .tags-check { margin: 0; }
.labels-emoji { display: grid; flex: none; place-items: center; inline-size: 32px; block-size: 32px; background: color-mix(in srgb, var(--tag) 18%, var(--wf-body)); border-radius: 9px; }
.labels-count { font-size: 14px; color: var(--wf-dimmed); }
.labels-pencil { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; color: var(--wf-dimmed); }
.labels-create, .wf-screen .labels-create b { color: var(--wf-accent); }
.labels-search[data-focus] i { inline-size: 2px; block-size: 20px; margin-inline-start: -6px; background: var(--wf-primary); }
.labels-none { display: grid; gap: 4px; justify-items: center; padding: 18px 12px; text-align: center; }
.labels-name { display: grid; grid-template-columns: 76px 1fr; gap: 12px; }
.labels-desk { display: grid; gap: 24px; align-content: start; min-block-size: 480px; padding: 20px 32px 32px; }
.wf-desktop:has(.labels-popover) .labels-desk { min-block-size: 540px; }
.wf-desktop:has(.wf-modal) .labels-desk { min-block-size: 660px; }
.labels-desk .labels-tabs { justify-content: start; grid-template-columns: repeat(3, 150px); }
.labels-desk .labels-head { display: flex; align-items: center; justify-content: space-between; }
.labels-desk .labels-head .wf-stack { grid-template-columns: 14px auto auto 14px; }
.labels-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 24px 40px; align-items: start; }
.labels-desk .labels-chips > span { min-block-size: 36px; }
.labels-rule { border-block-start: 1px solid var(--wf-border); }
.labels-anchor { position: relative; }
.labels-popover { display: grid; gap: 8px; padding: 10px; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 14px; box-shadow: 0 8px 24px rgb(0 0 0 / 14%); }
.labels-popover .labels-row { min-block-size: 44px; }
.labels-popover .wf-input { min-block-size: 42px; }
.labels-anchor > .labels-popover { position: absolute; inset-block-start: 50px; inset-inline-end: 0; z-index: 1; inline-size: min(370px, 100%); }
@media (max-width: 620px) {
  .labels-desk { padding: 14px 16px 24px; }
  .wf-desktop:has(.labels-popover) .labels-desk { min-block-size: 700px; }
  .labels-columns { grid-template-columns: minmax(0, 1fr); }
  .labels-desk .labels-tabs { grid-template-columns: repeat(3, 1fr); }
}
`;
