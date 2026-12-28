import assert from "node:assert/strict";
import path from "node:path";
import { it } from "node:test";
import { remarkLLMs } from "fumadocs-core/mdx-plugins/remark-llms";
import * as runtime from "react/jsx-runtime";
import remarkGfm from "remark-gfm";
import { filterDocsComponent, remarkDocsMarkdown } from "./mdx-markdown";
import { remarkRelatedCards } from "./remark-related-cards";

/** Agent-facing Markdown of a page, with the plugins of `source.config.ts` and `collections.ts`. */
async function toMarkdown(value: string): Promise<string> {
  // ESM only, while tsx loads this file as CommonJS.
  const { evaluate } = await import("@mdx-js/mdx");
  const page = await evaluate(
    { path: path.resolve("docs/deploy/backups.mdx"), value },
    {
      ...runtime,
      remarkPlugins: [
        remarkGfm,
        remarkRelatedCards,
        remarkDocsMarkdown,
        [remarkLLMs, { filterElement: filterDocsComponent, output: "string" }],
      ],
    },
  );
  return String(page["_markdown"]).trim();
}

it("drops the generator comment, the page layout and request-time components", async () => {
  const markdown = await toMarkdown(
    [
      "{/* This file was generated. */}",
      "",
      "export const layout = 1;",
      "",
      "Kept text.",
      "",
      "<ChangelogIndex />",
    ].join("\n"),
  );
  assert.equal(markdown, "Kept text.");
});

it("numbers steps and turns a leading heading into a bold line", async () => {
  const markdown = await toMarkdown(
    [
      "<Steps>",
      "  <Step>",
      "    ## First",
      "",
      "    Run it.",
      "  </Step>",
      "  <Step>Then stop.</Step>",
      "</Steps>",
    ].join("\n"),
  );
  assert.equal(markdown, "1. **First**\n   Run it.\n2. Then stop.");
});

it("quotes a callout with the components inside it already converted", async () => {
  const markdown = await toMarkdown(
    [
      '<Callout type="warn">',
      "  Read this.",
      "",
      '  <Card title="Backups" href="/docs/deploy/backups">Save data.</Card>',
      "</Callout>",
    ].join("\n"),
  );
  assert.equal(
    markdown,
    "> **Warning**\n>\n> Read this.\n>\n> - [Backups](/docs/deploy/backups): Save data.",
  );
});

it("keeps the command of every platform", async () => {
  const markdown = await toMarkdown('<PlatformCode posix="ls" windows={`dir`} />');
  assert.equal(
    markdown,
    [
      "**Windows (PowerShell)**\n\n```powershell\ndir\n```",
      "**macOS**\n\n```bash\nls\n```",
      "**Linux**\n\n```bash\nls\n```",
    ].join("\n\n"),
  );
});

it("gives a related link outside docs its repository address", async () => {
  const markdown = await toMarkdown(
    [
      "## Related",
      "",
      "- [Compose](../../deploy/bondery/README.md) — compose reference",
      "- Plain note",
    ].join("\n"),
  );
  assert.equal(
    markdown,
    [
      "## Related",
      "",
      "- [Compose](https://github.com/usebondery/bondery/blob/main/deploy/bondery/README.md): compose reference",
      "- Plain note",
    ].join("\n"),
  );
});
