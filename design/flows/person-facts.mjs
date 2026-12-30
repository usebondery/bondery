/** Dates, addresses and relationships of the person page. The page around them is the board `person`. */
import { createParts } from "./person/parts.mjs";
import { styles as pageStyles } from "./person/styles.mjs";
import { addresses } from "./person-facts/addresses.mjs";
import { dates } from "./person-facts/dates.mjs";
import { formSections } from "./person-facts/forms.mjs";
import { relationships } from "./person-facts/relationships.mjs";

export const title = "Dates, addresses and relationships";
export const status = "proposed";

export function render(kit) {
  const parts = createParts(kit);
  return [dates, addresses, relationships, ...formSections].map((draw) => draw(kit, parts));
}

export const styles = `${pageStyles}
.wf-row + .wf-figure { margin-block-start: 28px; }
.facts-title { font-size: 18px; }
.facts-desk { display: grid; gap: 14px; padding: 26px 32px; zoom: 1.2; }
.facts-desk .person-head > b { font-size: 18px; }
.facts-grid { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: 14px; align-items: start; }
.facts-note { flex: 1; color: var(--wf-text); }
.facts-chip { flex: none; padding: 3px 10px; font-size: 13px; font-weight: 600; color: color-mix(in srgb, var(--chip) 78%, var(--wf-text)); background: color-mix(in srgb, var(--chip) 15%, var(--wf-body)); border-radius: 99px; }
.facts-date { gap: 10px; padding-inline: 12px; }
.facts-desk .facts-date { gap: 16px; padding-inline: 16px; }
.facts-desk .facts-chip { min-inline-size: 112px; text-align: center; }
[style*="320px"] .facts-date { display: grid; grid-template-columns: auto 1fr auto; gap: 4px 12px; }
[style*="320px"] .facts-date > .facts-leaf { grid-row: span 2; }
[style*="320px"] .facts-date > .facts-chip { grid-row: 2; grid-column: 2; justify-self: start; }
[style*="320px"] .facts-date > .person-dots { grid-row: 1 / span 2; grid-column: 3; }
.facts-flag { flex: none; inline-size: 20px; block-size: 15px; overflow: hidden; border-radius: 3px; box-shadow: 0 0 0 1px rgb(0 0 0 / 12%); }
.facts-place { display: flex; gap: 8px; align-items: center; }
.facts-plug .wf-image { block-size: 200px; }
.facts-plug > .person-fact { border-block-start: 1px solid var(--wf-border); }
.facts-beside { display: grid; grid-template-columns: 1fr 1.25fr; }
.facts-beside > div { border-inline-end: 1px solid var(--wf-border); }
.facts-beside .wf-image { block-size: 100%; min-block-size: 264px; }
.facts-legend { display: flex; gap: 14px; align-items: center; }
.facts-legend .facts-chip { min-inline-size: 104px; text-align: center; }
.facts-bell { display: flex; gap: 6px; align-items: center; color: var(--wf-dimmed); }
.facts-leaf { display: grid; flex: none; inline-size: 46px; overflow: hidden; text-align: center; border: 1px solid var(--wf-border); border-radius: 12px; }
.facts-leaf em { padding-block: 2px; font-size: 11px; font-style: normal; font-weight: 600; color: white; background: var(--wf-primary); }
.facts-leaf strong { padding-block: 2px 3px; font-size: 18px; }
.facts-people { display: grid; gap: 6px; }
.facts-people > p { font-size: 14px; }
.facts-faces { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px 8px; padding-block: 8px; }
.facts-faces[data-wide] { grid-template-columns: repeat(6, 1fr); }
.facts-portrait { display: grid; align-content: start; justify-items: center; font-size: 14px; text-align: center; }
.facts-portrait b { margin-block-start: 8px; }
.facts-result { display: flex; gap: 10px; align-items: center; min-block-size: 46px; padding-inline: 14px; font-size: 15px; }
.facts-result + .facts-result { border-block-start: 1px solid var(--wf-border); }
.facts-preview { display: flex; gap: 14px; align-items: center; padding: 12px 16px; background: var(--wf-muted); border-radius: 14px; }
.facts-full { padding-block-start: 16px; border-block-start: 1px dashed var(--wf-border); }
.person-list { gap: 22px; }
@media (max-width: 620px) {
  .facts-desk { padding: 20px 14px; }
  .facts-note { display: none; }
  .facts-beside { grid-template-columns: minmax(0, 1fr); }
  .facts-beside .wf-image { order: -1; block-size: 200px; min-block-size: 0; }
  .facts-grid { grid-template-columns: minmax(0, 1fr); }
  .facts-faces[data-wide] { grid-template-columns: repeat(3, 1fr); }
}
`;
