/** Styles of the parts that only this board has, and the stylesheet of `NumberedSteps`. */
import { readFileSync } from "node:fs";

const numberedSteps = readFileSync(
  new URL("../../../packages/mantine-next/src/NumberedSteps/numberedSteps.css", import.meta.url),
  "utf8",
);

export const styles = `${numberedSteps}
.numberedSteps { --mantine-spacing-sm: 12px; --mantine-color-default-border: var(--wf-border); }
.wf-screen .numberedStepBody p { font-size: 14px; color: var(--wf-text); }
.mcp-step { display: flex; gap: 12px; align-items: flex-start; }
.mcp-marker { display: grid; flex: none; place-items: center; inline-size: 28px; block-size: 28px; font-size: 14px; font-weight: 700; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 12%, var(--wf-body)); border-radius: 50%; }
.mcp-dialog > p { margin-block-start: -8px; }
.wf-phone .wf-content, .wf-phone .wf-modal { grid-template-columns: minmax(0, 1fr); }
.wf-screen u { color: var(--wf-accent); text-decoration: none; }
.mcp-group p { font-size: 14px; }
.wf-content > .wf-button { justify-content: center; }
.mcp-empty { display: grid; gap: 8px; justify-items: center; padding: 28px 20px; text-align: center; }
.mcp-empty > svg { color: var(--wf-accent); }
.mcp-empty p { font-size: 14px; }
.mcp-empty .wf-button { min-block-size: 44px; margin-block-start: 8px; }

.mcp-logo { display: grid; flex: none; place-items: center; inline-size: 28px; block-size: 28px; object-fit: contain; }
.mcp-mono { background: currentcolor; mask: var(--mcp-logo) center / contain no-repeat; }
.mcp-list { overflow: hidden; border: 1px solid var(--wf-border); border-radius: 14px; }
.mcp-row { display: flex; gap: 14px; align-items: center; min-block-size: 68px; padding: 10px 14px 10px 16px; }
.mcp-row + .mcp-row { border-block-start: 1px solid var(--wf-border); }
.mcp-row > div { flex: 1; min-inline-size: 0; }
.mcp-row p { font-size: 14px; }
.mcp-row[data-active] { background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); }
.mcp-address { padding: 12px; text-align: center; background: var(--wf-muted); border-radius: 10px; }
.mcp-done { display: flex; gap: 4px; align-items: center; margin-block-start: 2px; font-size: 14px; font-weight: 500; color: color-mix(in srgb, rgb(47 158 68) 80%, var(--wf-text)); }
.mcp-access { display: inline-block; padding: 2px 10px; margin-block-start: 6px; font-size: 12px; font-weight: 500; background: var(--wf-muted); border-radius: 99px; }

.mcp-today { display: flex; flex-wrap: wrap; gap: 10px; }
.mcp-today span { padding: 8px 14px; font-size: 14px; font-weight: 600; border: 1px solid var(--wf-border); border-radius: 10px; }
.mcp-today [data-off] { opacity: 0.5; }
.wf-screen code { overflow: hidden; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }

.mcp-art { display: grid; place-items: center; padding-block: 8px; overflow: hidden; background: linear-gradient(160deg, var(--wf-panel-from), var(--wf-panel-to)); border-radius: 16px; }
.mcp-copy { margin-block-start: 8px; }
.mcp-copy > div { display: flex; align-items: center; min-block-size: 44px; padding-inline-start: 12px; background: var(--wf-muted); border: 1px solid var(--wf-border); border-radius: 10px; }
.mcp-copy code { flex: 1; min-inline-size: 0; }
.mcp-copy span { display: flex; gap: 6px; align-items: center; padding-inline: 12px; font-size: 14px; font-weight: 600; color: var(--wf-accent); }
.mcp-copy[data-error] > div { border-color: rgb(224 49 49); }
.mcp-copy em { display: block; margin-block-start: 6px; font-size: 14px; font-style: normal; color: color-mix(in srgb, rgb(224 49 49) 80%, var(--wf-text)); }

.mcp-message { display: grid; gap: 8px; text-align: center; }
.mcp-message h4 { font-size: 22px; font-weight: 600; text-wrap: balance; }
.mcp-message p { text-wrap: balance; }
.mcp-question { display: grid; gap: 4px; padding: 16px; text-align: center; background: color-mix(in srgb, var(--wf-primary) 8%, var(--wf-body)); border-radius: 14px; }
.mcp-question small { min-block-size: 0; font-size: 13px; color: var(--wf-dimmed); }
.mcp-reasons { display: grid; gap: 12px; padding: 16px; font-size: 15px; background: var(--wf-muted); border-radius: 14px; }

.mcp-page { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 36px 20px; background: color-mix(in srgb, black 42%, var(--wf-body)); }
.mcp-dialog { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; inline-size: 860px; max-inline-size: 100%; padding: 20px; background: var(--wf-body); border-radius: 16px; }
.mcp-dialog .wf-modal-title { font-size: 18px; }
.mcp-panes { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 28px; }
.mcp-pane { display: flex; flex-direction: column; gap: 18px; min-block-size: 440px; }
.mcp-pane > h4 { font-size: 22px; font-weight: 600; }
.mcp-pane > .wf-spinner { margin: 0 auto; }
.mcp-footer { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; margin-block-start: auto; }
.mcp-footer .wf-button { min-block-size: 42px; }
@media (max-width: 620px) { .mcp-panes { grid-template-columns: minmax(0, 1fr); } }
`;
