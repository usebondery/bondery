/** Styles of the parts that only the people board has. */
export const styles = `
.people-tools { display: flex; gap: 8px; }
.people-tools .wf-search { flex: 1; min-inline-size: 0; min-block-size: 48px; white-space: nowrap; }
.people-tools .wf-search[data-focus] { background: var(--wf-body); border-color: var(--wf-primary); }
.people-tools .wf-square { flex: none; inline-size: 44px; block-size: 48px; margin: 0; }
.people-tools [data-active] { color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); border-color: var(--wf-accent); }
.people-query { flex: 1; color: var(--wf-text); }
.people-hint { overflow: hidden; text-overflow: ellipsis; }
.wf-phone .people-tools .wf-search { gap: 8px; padding-inline: 12px; }
[style*="320px"] .people-tools { gap: 6px; }
[style*="320px"] .people-tools .wf-search { gap: 6px; padding-inline: 8px; }
.wf-phone .wf-content { grid-template-columns: minmax(0, 1fr); }
.people-summary, .people-bulk { display: flex; gap: 10px; align-items: center; min-block-size: 36px; padding-inline: 4px; font-size: 15px; white-space: nowrap; }
.people-summary > span:first-child { color: var(--wf-dimmed); }
.people-summary > u { margin-inline-start: auto; }
.people-summary u, .people-bulk u { font-weight: 600; color: var(--wf-accent); text-decoration: none; }
.people-blank { display: block; inline-size: 90px; block-size: 12px; background: var(--wf-border); border-radius: 99px; }
.people-letter { padding: 6px 16px; font-size: 13px; font-weight: 600; color: var(--wf-dimmed); background: var(--wf-muted); }
.people-row { display: flex; gap: 14px; align-items: center; min-block-size: 64px; padding-inline: 16px; }
.people-row + .people-row, .people-wide + .people-wide { border-block-start: 1px solid var(--wf-border); }
.people-row[data-checked], .people-wide[data-checked] { background: color-mix(in srgb, var(--wf-primary) 8%, var(--wf-body)); }
.people-face { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; font-size: 15px; font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 15%, var(--wf-body)); border-radius: 50%; }
.people-face[data-checked] { color: #fff; background: var(--wf-primary); }
.people-row[data-held] { position: relative; background: color-mix(in srgb, var(--wf-text) 9%, var(--wf-body)); }
.people-row[data-held]::after { position: absolute; inset-inline-end: 84px; inline-size: 52px; block-size: 52px; content: ""; background: color-mix(in srgb, var(--wf-primary) 30%, transparent); border: 2px solid var(--wf-primary); border-radius: 50%; }
.people-text { flex: 1; min-inline-size: 0; }
.people-text b, .people-text p { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.people-text p { font-size: 14px; }
.people-date { flex: none; font-size: 14px; color: var(--wf-dimmed); }
.people-row[data-skeleton] i { display: block; background: var(--wf-border); border-radius: 99px; }
.people-row[data-skeleton] > i { inline-size: 44px; block-size: 44px; }
.people-row[data-skeleton] div { display: grid; gap: 9px; }
.people-row[data-skeleton] div i { inline-size: 130px; block-size: 12px; }
.people-row[data-skeleton] div i + i { inline-size: 190px; block-size: 10px; }
.people-import { position: absolute; inset-block-end: 26px; inset-inline-end: 88px; display: grid; place-items: center; inline-size: 48px; block-size: 48px; background: var(--wf-surface); border-radius: 50%; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); }
.people-add { position: absolute; inset-block-end: 20px; inset-inline-end: 16px; display: grid; place-items: center; inline-size: 60px; block-size: 60px; color: #fff; background: var(--wf-primary); border-radius: 50%; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); }
.wf-phone .people-bar { position: absolute; inset-block-end: 20px; inset-inline-start: 50%; display: flex; align-items: center; block-size: 60px; padding-inline: 22px 8px; background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: 99px; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); translate: -50%; }
.people-bar b { margin-inline-end: 10px; }
.people-bar span { display: grid; place-items: center; inline-size: 50px; block-size: 50px; }
.people-bar [data-icon="Trash"], .people-bulk [data-icon="Trash"] { color: #e03131; }
[class^="people-"] [data-off] { opacity: 0.4; }
.wf-phone[data-scrollable] .wf-content { padding-block-end: 0; }
.people-message { display: grid; gap: 12px; justify-items: center; padding: 36px 12px; text-align: center; }
.people-message strong { margin-block-start: 8px; font-size: 20px; }
.people-message p { max-inline-size: 300px; }
.people-message .wf-button { justify-content: center; inline-size: 100%; max-inline-size: 300px; border-radius: 99px; }
.people-more { display: grid; gap: 12px; justify-items: center; padding: 18px; }
.people-app { display: flex; min-block-size: 560px; }
.people-nav { display: grid; flex: none; gap: 4px; align-content: start; inline-size: 230px; padding: 24px 14px; border-inline-end: 1px solid var(--wf-border); }
.people-nav strong { padding: 0 12px 14px; font-size: 19px; }
.people-nav div { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 10px; }
.people-nav [data-active] { color: #fff; background: var(--wf-primary); }
.people-page { position: relative; display: grid; flex: 1; gap: 14px; align-content: start; min-inline-size: 0; padding: 26px 32px; }
.people-header { display: flex; gap: 10px; align-items: center; margin-block-end: 6px; }
.people-header h4 { display: flex; gap: 10px; align-items: center; margin-inline-end: auto; }
.people-header .wf-button { min-block-size: 44px; }
.people-tool { display: flex; flex: none; gap: 8px; align-items: center; padding-inline: 16px; font-weight: 500; background: var(--wf-muted); border: 1px solid transparent; border-radius: 12px; }
.people-table { overflow: hidden; border: 1px solid var(--wf-border); border-radius: 14px; }
.people-wide { display: grid; grid-template-columns: 20px minmax(0, 1.5fr) minmax(0, 1.4fr) minmax(0, 1fr) 118px 84px 20px; gap: 14px; align-items: center; min-block-size: 48px; padding-inline: 16px; font-size: 14px; }
.people-wide > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.people-wide > .people-name { display: flex; gap: 8px; align-items: center; justify-self: start; max-inline-size: 100%; padding: 2px 12px 2px 2px; font-weight: 500; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); border-radius: 99px; }
.people-name .people-face { inline-size: 28px; block-size: 28px; font-size: 11px; }
.people-wide[data-head] { min-block-size: 42px; font-size: 13px; font-weight: 600; }
.people-check { display: grid; place-items: center; inline-size: 20px; block-size: 20px; color: #fff; border: 2px solid var(--wf-border); border-radius: 6px; }
.people-check[data-checked] { background: var(--wf-primary); border-color: var(--wf-primary); }
.people-channels { display: flex; gap: 10px; color: var(--wf-dimmed); }
.people-bulk { gap: 16px; justify-content: space-between; }
.people-bulk p { font-size: 14px; }
.people-bulk-actions { display: flex; gap: 8px; }
.people-bulk-actions span { display: flex; gap: 8px; align-items: center; min-block-size: 34px; padding-inline: 12px; background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: 10px; }
.people-bulk em { font-style: normal; }
@media (max-width: 620px) {
  .people-page { padding: 20px 14px; }
  .people-wide { grid-template-columns: 20px minmax(0, 1fr) 20px; }
}
`;
