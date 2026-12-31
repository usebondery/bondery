/** Styles of the parts that only the people board has. */
export const styles = `
.people-tools { display: flex; gap: 10px; }
.people-tools .wf-search { flex: 1; min-inline-size: 0; min-block-size: 48px; white-space: nowrap; }
.people-tools .wf-search[data-focus] { background: var(--wf-body); border-color: var(--wf-primary); }
.people-tools .wf-square { flex: none; margin: 0; }
.people-tools [data-active] { color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); border-color: var(--wf-accent); }
.people-query { flex: 1; color: var(--wf-text); }
.people-summary, .people-bulk { display: flex; gap: 10px; align-items: center; min-block-size: 36px; padding-inline: 4px; font-size: 15px; white-space: nowrap; }
.people-summary > span:first-child { color: var(--wf-dimmed); }
.people-summary > u, .people-bulk > u:last-child { margin-inline-start: auto; }
.people-summary u, .people-bulk u, .people-popover u { font-weight: 600; color: var(--wf-accent); text-decoration: none; }
.people-blank { display: block; inline-size: 90px; block-size: 12px; background: var(--wf-border); border-radius: 99px; }
.people-chip { display: flex; gap: 8px; align-items: center; min-block-size: 34px; padding-inline: 12px 10px; font-size: 14px; font-weight: 500; background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: 99px; }
.people-dot { flex: none; inline-size: 12px; block-size: 12px; background: var(--tag); border-radius: 50%; }
.people-letter { padding: 6px 16px; font-size: 13px; font-weight: 600; color: var(--wf-dimmed); background: var(--wf-muted); }
.people-row { display: flex; gap: 14px; align-items: center; min-block-size: 64px; padding-inline: 16px; }
.people-row + .people-row, .people-wide + .people-wide { border-block-start: 1px solid var(--wf-border); }
.people-row[data-checked], .people-wide[data-checked] { background: color-mix(in srgb, var(--wf-primary) 8%, var(--wf-body)); }
.people-face { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; font-size: 15px; font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 15%, var(--wf-body)); border-radius: 50%; }
.people-face[data-checked] { color: #fff; background: var(--wf-primary); }
.people-face[data-empty] { background: none; border: 2px solid var(--wf-border); }
.people-text { flex: 1; min-inline-size: 0; }
.people-text b, .people-text p { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.people-text p { font-size: 14px; }
.people-date { flex: none; font-size: 14px; color: var(--wf-dimmed); }
.people-row[data-skeleton] i { display: block; background: var(--wf-border); border-radius: 99px; }
.people-row[data-skeleton] > i { inline-size: 44px; block-size: 44px; }
.people-row[data-skeleton] div { display: grid; gap: 9px; }
.people-row[data-skeleton] div i { inline-size: 130px; block-size: 12px; }
.people-row[data-skeleton] div i + i { inline-size: 190px; block-size: 10px; }
.people-add { position: absolute; inset-block-end: 20px; inset-inline-end: 16px; display: grid; place-items: center; inline-size: 60px; block-size: 60px; color: #fff; background: var(--wf-primary); border-radius: 50%; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); }
.people-sort, .people-tags { display: grid; gap: 2px; }
.people-sort strong, .people-tags strong { font-size: 14px; font-weight: 600; }
.people-sort > div:not(.people-switch) { display: flex; gap: 14px; align-items: center; min-block-size: 46px; }
.people-sort [data-selected] { font-weight: 600; }
.people-sort [data-selected] .wf-radio { background: #fff; border: 7px solid var(--wf-primary); }
.people-switch { display: grid; grid-template-columns: 1fr 1fr; padding: 4px; margin-block-start: 6px; text-align: center; background: var(--wf-muted); border-radius: 99px; }
.people-switch span { padding: 9px; color: var(--wf-dimmed); border-radius: 99px; }
.people-switch [data-on] { font-weight: 600; color: var(--wf-text); background: var(--wf-surface); box-shadow: 0 1px 4px rgb(0 0 0 / 16%); }
.people-pills { display: flex; flex-wrap: wrap; gap: 8px; margin-block-start: 8px; }
.people-pills span { display: flex; gap: 8px; align-items: center; min-block-size: 44px; padding-inline: 14px; border: 1px solid var(--wf-border); border-radius: 99px; }
.people-pills [data-on] { font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); border-color: var(--wf-accent); }
.wf-phone .people-bar { position: absolute; inset-block-end: 20px; inset-inline-start: 50%; display: flex; align-items: center; block-size: 60px; padding-inline: 22px 8px; background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: 99px; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); translate: -50%; }
.people-bar b { margin-inline-end: 10px; }
.people-bar span { display: grid; place-items: center; inline-size: 50px; block-size: 50px; }
.people-bar [data-icon="Trash"], .people-bulk [data-icon="Trash"], .people-actions [data-danger] { color: #e03131; }
.people-actions > div { display: flex; gap: 16px; align-items: center; min-block-size: 56px; }
.people-actions small:empty { display: none; }
.people-actions small { display: block; min-block-size: 0; font-size: 14px; }
[class^="people-"] [data-off] { opacity: 0.4; }
.wf-phone[data-scrollable] .wf-content { padding-block-end: 0; }
.people-message { display: grid; gap: 12px; justify-items: center; padding: 36px 12px; text-align: center; }
.people-message strong { margin-block-start: 8px; font-size: 20px; }
.people-message p { max-inline-size: 300px; }
.people-message .wf-button { justify-content: center; inline-size: 100%; max-inline-size: 300px; border-radius: 99px; }
.wf-phone .wf-modal .wf-button { border-radius: 99px; }
.people-more { display: grid; gap: 12px; justify-items: center; padding: 18px; }
.people-app { display: flex; min-block-size: 560px; }
.people-nav { display: grid; flex: none; gap: 4px; align-content: start; inline-size: 230px; padding: 24px 14px; border-inline-end: 1px solid var(--wf-border); }
.people-nav strong { padding: 0 12px 14px; font-size: 19px; }
.people-nav div { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 10px; }
.people-nav [data-active] { color: #fff; background: var(--wf-primary); }
.people-page { position: relative; display: grid; flex: 1; gap: 14px; align-content: start; min-inline-size: 0; padding: 26px 32px; }
.people-header { display: flex; gap: 10px; align-items: center; margin-block-end: 6px; }
.people-header h4 { display: flex; gap: 10px; align-items: center; margin-inline-end: auto; }
.people-header .wf-square { flex: none; inline-size: 44px; block-size: 44px; margin: 0; color: var(--wf-accent); border-color: var(--wf-accent); }
.people-header .wf-button { min-block-size: 44px; }
.people-tool { display: flex; flex: none; gap: 8px; align-items: center; padding-inline: 16px; font-weight: 500; background: var(--wf-muted); border: 1px solid transparent; border-radius: 12px; }
.people-wide { display: grid; grid-template-columns: 20px 40px minmax(0, 1fr) 150px 130px 90px 20px; gap: 14px; align-items: center; min-block-size: 58px; padding-inline: 16px; font-size: 15px; }
.people-wide .people-face { inline-size: 40px; block-size: 40px; font-size: 14px; }
.people-wide[data-head] { min-block-size: 42px; font-size: 13px; font-weight: 600; color: var(--wf-dimmed); }
.people-first { grid-column: 2 / 4; }
.people-check { display: grid; place-items: center; inline-size: 20px; block-size: 20px; color: #fff; border: 2px solid var(--wf-border); border-radius: 6px; }
.people-check[data-checked] { background: var(--wf-primary); border-color: var(--wf-primary); }
.people-channels { display: flex; gap: 10px; color: var(--wf-dimmed); }
.people-bulk { gap: 16px; }
.people-bulk-actions { display: flex; gap: 8px; }
.people-bulk-actions span { display: flex; gap: 8px; align-items: center; min-block-size: 34px; padding-inline: 12px; background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: 10px; }
.people-bulk em { font-style: normal; }
.people-popover { position: absolute; inset-block-start: 152px; inset-inline-end: 32px; display: grid; gap: 16px; inline-size: 330px; padding: 18px; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 14px; box-shadow: 0 10px 30px rgb(0 0 0 / 18%); }
.people-popover .people-sort > div:not(.people-switch) { min-block-size: 36px; }
.people-popover .people-pills span { min-block-size: 34px; font-size: 14px; }
.people-popover > u { justify-self: end; }
.wf-desktop:has(.people-tablet) { max-inline-size: 820px; }
.people-tablet .people-nav { inline-size: 210px; }
.people-tablet .people-page { padding: 24px 20px; }
@media (max-width: 620px) {
  .people-page { padding: 20px 14px; }
  .people-wide { grid-template-columns: 20px 40px minmax(0, 1fr) 20px; }
  .people-place, .people-last, .people-channels { display: none; }
  .people-popover { inset-inline-end: 14px; }
}
`;
