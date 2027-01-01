/** Styles of the parts that only the home board has. */
export const styles = `
.wf-phone .wf-content { grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; }
.wf-row + .wf-figure { margin-block-start: 22px; }
.wf-phone[data-scrollable] .wf-content { padding-block-end: 0; }
.home-logo { flex: none; inline-size: 30px; block-size: 30px; background: var(--wf-bondery) center / contain no-repeat; }
.wf-topbar .home-logo { margin-inline-end: -4px; }
.home-title h4 { font-size: 26px; }
.home-lead { margin-block-start: 4px !important; }
.home-label { display: flex; justify-content: space-between; margin-block: 6px -6px; padding-inline: 4px; font-size: 15px; font-weight: 600; }
.home-link { font-weight: 600; color: var(--wf-accent); text-decoration: none; }
.home-face { display: grid; flex: none; place-items: center; inline-size: var(--face); block-size: var(--face); font-size: calc(var(--face) * 0.34); font-weight: 600; color: color-mix(in srgb, var(--hue) 75%, var(--wf-text)); background: color-mix(in srgb, var(--hue) 18%, var(--wf-body)); border-radius: 50%; }
.home-row { display: flex; gap: 14px; align-items: center; min-block-size: 68px; padding: 8px 16px; }
.home-row + .home-row { border-block-start: 1px solid var(--wf-border); }
.home-text { flex: 1; min-inline-size: 0; }
.home-text b, .home-text p { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.home-text p { font-size: 14px; }
.home-mark { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; font-size: 20px; background: var(--wf-muted); border-radius: 50%; }
.home-date { flex: none; font-size: 14px; color: var(--wf-dimmed); }
.home-opened { display: grid; gap: 14px; padding: 16px; }
.home-opened .wf-button, .home-pane .wf-button { min-block-size: 44px; justify-content: center; }
.home-who { display: flex; gap: 14px; align-items: center; }
.home-who .home-text b { font-size: 19px; }
.home-memory { padding: 12px 14px; font-size: 15px; background: var(--wf-muted); border-radius: 12px; }
.home-memory p { margin-block-end: 3px; font-size: 13px; }
.home-ways { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.home-ways span { display: grid; gap: 4px; place-items: center; padding-block: 10px; font-size: 14px; font-weight: 500; background: color-mix(in srgb, var(--wf-primary) 9%, var(--wf-body)); border: 1px solid transparent; border-radius: 12px; }
.home-ways i { font-size: 21px; font-style: normal; line-height: 1.2; }
.home-ways [data-selected] { border-color: var(--wf-accent); box-shadow: inset 0 0 0 1px var(--wf-accent); }
.home-second, .home-first { position: absolute; display: grid; place-items: center; border-radius: 50%; box-shadow: 0 2px 10px rgb(0 0 0 / 18%); }
.home-second { inset-block-end: 26px; inset-inline-end: 88px; inline-size: 48px; block-size: 48px; background: var(--wf-surface); }
.home-first { inset-block-end: 20px; inset-inline-end: 16px; inline-size: 60px; block-size: 60px; color: #fff; background: var(--wf-primary); }
.home-calm { display: grid; gap: 10px; justify-items: center; padding: 26px 12px; text-align: center; }
.home-calm h4 { font-size: 22px; }
.home-calm p { max-inline-size: 300px; }
.wf-content[data-center] .wf-stack { inline-size: 100%; }
.home-check { display: grid; flex: none; place-items: center; inline-size: 26px; block-size: 26px; color: #fff; border: 2px solid var(--wf-border); border-radius: 8px; }
.home-check[data-checked] { background: var(--wf-primary); border-color: var(--wf-primary); }
.home-center .wf-button { justify-content: center; }
.home-often { display: flex; flex: none; gap: 2px; align-items: center; font-size: 14px; font-weight: 500; color: var(--wf-accent); }
.home-faces { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 4px; }
.home-faces > div { display: grid; gap: 6px; justify-items: center; font-size: 14px; }
.home-dock { position: absolute; inset-block-end: 0; inset-inline: 0; padding: 30px 16px 20px; background: linear-gradient(transparent, var(--wf-body) 40%); }
.home-field { display: flex; gap: 12px; align-items: center; min-block-size: 60px; padding-inline: 20px; font-size: 17px; color: var(--wf-dimmed); background: var(--wf-surface); border: 2px solid var(--wf-primary); border-radius: 99px; box-shadow: 0 4px 16px rgb(0 0 0 / 14%); }
.home-field b { font-weight: 500; }
.home-field[data-state="typing"] { position: absolute; inset-block-end: 302px; inset-inline: 16px; }
.home-field[data-state="wide"] { inline-size: 100%; }
.home-field > span:not([class]), .home-field b { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.home-field > svg { color: var(--wf-accent); }
.home-field { padding-inline-end: 10px; }
.home-mic, .home-send { display: grid; flex: none; place-items: center; inline-size: 44px; block-size: 44px; border-radius: 50%; }
.home-send { color: #fff; background: var(--wf-primary); }
[style*="320px"] .home-field { gap: 8px; padding-inline: 14px 4px; font-size: 16px; }
.home-send[data-off] { opacity: 0.4; }
.home-composer { padding: 16px 10px 10px 18px; background: var(--wf-surface); border: 2px solid var(--wf-primary); border-radius: 24px; box-shadow: 0 4px 16px rgb(0 0 0 / 12%); }
.home-composer p { min-block-size: 34px; text-align: start; }
.home-composer div { display: flex; gap: 6px; justify-content: flex-end; }
.home-composer[data-off] { border-color: var(--wf-border); box-shadow: none; }
.home-composer[data-off] div, .home-row[data-off] .wf-tile { opacity: 0.4; }
.home-prompts { display: flex; flex-wrap: wrap; gap: 8px; }
.home-prompts span { display: grid; align-items: center; min-block-size: 44px; padding-inline: 16px; font-size: 15px; background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: 99px; }
.home-said { justify-self: end; max-inline-size: 290px; padding: 12px 16px; background: color-mix(in srgb, var(--wf-primary) 14%, var(--wf-body)); border-radius: 20px 20px 4px; }
.home-write { display: flex; gap: 6px; align-items: center; min-block-size: 30px; margin-block: 8px -4px; }
.home-offer { padding: 0 16px 16px; }
.home-offer .wf-button { justify-content: center; min-block-size: 44px; }
.home-gap { block-size: 22px; }
.home-results { display: grid; gap: 12px; }
.home-results { position: absolute; inset-block-end: 378px; inset-inline: 16px; }
.home-pill { display: flex; flex: none; gap: 6px; align-items: center; min-block-size: 44px; padding-inline: 14px; font-size: 15px; font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 9%, var(--wf-body)); border-radius: 99px; }
.home-raised .wf-modal { inset-block-end: 290px; gap: 12px; padding-block-end: 16px; }
.home-raised .wf-button { justify-content: center; }
.home-switch { display: flex; gap: 10px; align-items: center; font-size: 15px; }
.home-switch i { inline-size: 42px; block-size: 24px; background: radial-gradient(circle at 30px 50%, #fff 8px, transparent 9px) var(--wf-primary); border-radius: 99px; }
.home-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.home-week > div { display: grid; gap: 3px; justify-items: center; padding-block: 8px; font-size: 12px; color: var(--wf-dimmed); border-radius: 12px; }
.home-week b { font-size: 18px; }
.home-week i { inline-size: 6px; block-size: 6px; border-radius: 50%; }
.home-week [data-full] { background: var(--wf-primary); }
.home-week [data-today] { color: #fff; background: var(--wf-primary); }
.home-week [data-today] b { color: #fff; }
.home-week [data-today] [data-full] { background: #fff; }
.home-day { display: grid; grid-template-columns: 50px minmax(0, 1fr); gap: 10px; }
.home-when { padding-block-start: 14px; font-size: 15px; }
.home-when p { font-size: 13px; }
.home-day .home-row { gap: 12px; padding-inline: 12px; }
.home-day .home-text p { white-space: normal; }
.home-blank { inline-size: 210px; block-size: 26px; background: var(--wf-border); border-radius: 99px; }
.home-blank[data-tall] { inline-size: auto; block-size: 236px; margin: 16px; background: var(--wf-muted); border-radius: 12px; }
.home-row[data-skeleton] i { display: block; background: var(--wf-border); border-radius: 99px; }
.home-row[data-skeleton] > i { inline-size: 44px; block-size: 44px; }
.home-row[data-skeleton] div { display: grid; gap: 9px; }
.home-row[data-skeleton] div i { inline-size: 130px; block-size: 12px; }
.home-row[data-skeleton] div i + i { inline-size: 190px; block-size: 10px; }
.home-failed { display: grid; gap: 8px; padding: 18px; text-align: center; }
.home-failed .wf-button { justify-content: center; margin-block-start: 6px; }
.home-app { display: flex; min-block-size: 620px; }
.home-nav { display: grid; flex: none; gap: 4px; align-content: start; inline-size: 220px; padding: 24px 14px; border-inline-end: 1px solid var(--wf-border); }
.home-nav strong { display: flex; gap: 10px; align-items: center; padding: 0 12px 14px; font-size: 19px; }
.home-nav div { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 10px; }
.home-nav [data-active] { color: #fff; background: var(--wf-primary); }
.home-page { display: grid; flex: 1; gap: 18px; grid-template-columns: minmax(0, 1fr); align-content: start; min-inline-size: 0; padding: 26px 32px; }
.home-header { display: flex; gap: 10px; align-items: center; }
.home-header .home-field { flex: 1; min-inline-size: 0; min-block-size: 52px; font-size: 16px; }
.home-header .wf-button { min-block-size: 44px; }
.home-split { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 24px; }
.home-list, .home-pane, .home-group { display: grid; gap: 14px; align-content: start; min-inline-size: 0; }
.home-stack .home-row { border: 0; }
.home-stack [data-active] { background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); border-radius: 14px; }
.home-pane { padding: 22px; border: 1px solid var(--wf-border); border-radius: 16px; }
.home-pane .home-who .home-text b { font-size: 24px; }
.home-end { display: grid; margin-block-start: 6px; }
.home-hero { display: grid; gap: 14px; justify-items: center; inline-size: 100%; max-inline-size: 620px; margin-inline: auto; padding-block: 22px 8px; text-align: center; }
.home-hero .home-composer { inline-size: 100%; }
.home-hero .home-prompts { justify-content: center; }
.home-hero .home-lead { font-size: 14px; }
.wf-desktop .home-faces { grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); }
.home-columns { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 24px; margin-block-start: 8px; }
.home-columns-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.home-column { display: grid; gap: 8px; align-content: start; min-block-size: 220px; padding: 10px 5px; background: var(--wf-muted); border: 2px solid transparent; border-radius: 14px; }
.home-column > p { padding-inline: 4px; font-size: 14px; }
.home-column[data-today] { background: color-mix(in srgb, var(--wf-primary) 9%, var(--wf-body)); border-color: var(--wf-primary); }
.home-event { display: grid; gap: 4px; padding: 9px 7px; font-size: 12px; white-space: nowrap; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 10px; }
.home-event b { white-space: normal; }
.home-compare { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
.home-compare > div { padding: 14px 16px; border: 1px solid color-mix(in srgb, currentcolor 18%, transparent); border-radius: 12px; }
.home-compare p { min-block-size: 40px; margin: 4px 0 10px; }
.home-compare dt { margin-block-start: 8px; font-size: 12px; opacity: 0.65; }
.home-compare dd { margin: 0; }
@media (max-width: 620px) {
  .home-page { padding: 20px 14px; }
  .home-split, .home-columns { grid-template-columns: minmax(0, 1fr); }
  .home-columns-week { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
`;
