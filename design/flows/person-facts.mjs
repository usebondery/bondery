/** Variants for three sections of the person page. The page around them is the board `person`. */
import { createParts } from "./person/parts.mjs";
import { styles as pageStyles } from "./person/styles.mjs";
import { formSections } from "./person-facts/forms.mjs";
import { variantSections } from "./person-facts/variants.mjs";

export const title = "Dates, addresses and relationships";
export const status = "proposed";

export function render(kit) {
  const parts = createParts(kit);
  return [...variantSections, ...formSections].map((draw) => draw(kit, parts));
}

export const styles = `${pageStyles}
.wf-row + .wf-figure { margin-block-start: 28px; }
.facts-next { display: flex; flex-wrap: wrap; gap: 0 12px; }
.facts-next[data-stacked] { display: grid; }
.facts-title { font-size: 18px; }
.facts-desk { display: grid; gap: 14px; padding: 26px 32px; zoom: 1.2; }
.facts-desk .person-head > b { font-size: 18px; }
.facts-grid { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: 14px; align-items: start; }
.facts-row { display: grid; grid-template-columns: var(--cells); gap: 14px; align-items: center; min-block-size: 54px; padding-inline: 16px; }
.facts-row + .facts-row, .facts-open { border-block-start: 1px solid var(--wf-border); }
.facts-bell { display: flex; gap: 6px; align-items: center; color: var(--wf-dimmed); }
.facts-leaf { display: grid; flex: none; inline-size: 46px; overflow: hidden; text-align: center; border: 1px solid var(--wf-border); border-radius: 12px; }
.facts-leaf em { padding-block: 2px; font-size: 11px; font-style: normal; font-weight: 600; color: white; background: var(--wf-primary); }
.facts-leaf strong { padding-block: 2px 3px; font-size: 18px; }
.facts-open { display: grid; gap: 14px; padding: 16px; background: color-mix(in srgb, var(--wf-primary) 5%, var(--wf-body)); }
.facts-map { position: relative; }
.facts-map i { position: absolute; }
.facts-buttons { display: grid; grid-template-columns: 1.5fr 1fr; gap: 8px; padding: 0 12px 12px; }
.facts-buttons .wf-button { justify-content: center; min-block-size: 44px; font-size: 14px; }
.facts-map-button { color: var(--wf-accent); }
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
  .facts-grid { grid-template-columns: minmax(0, 1fr); }
  .facts-row { grid-template-columns: 1fr 1fr; padding-block: 10px; }
  .facts-faces[data-wide] { grid-template-columns: repeat(3, 1fr); }
}
`;
