import assert from "node:assert/strict";
import { it } from "node:test";
import { resultText, toSearchGroups } from "./docs-search";

it("shows a table row as header and cell pairs", () => {
  const row = "| Routes | API key |\n| ------ | ------- |\n| Tags \\| groups | Yes |";
  assert.equal(resultText(row), "Routes: Tags | groups · API key: Yes");
});

it("keeps other text as it is, also when it holds angle brackets or a pipe", () => {
  assert.equal(resultText("Use `Promise<Page>` here."), "Use `Promise<Page>` here.");
  assert.equal(resultText("| not a table"), "| not a table");
});

it("labels a text hit with its page and groups it under its tab", () => {
  const url = "/docs/deploy/installation#start-services";
  const [group] = toSearchGroups([
    { breadcrumbs: ["Installation"], content: "Start it.", id: "1", type: "text", url },
  ]);
  assert.deepEqual(group?.actions, [
    { description: "Start it.", id: "1", label: "Installation", url },
  ]);
});
