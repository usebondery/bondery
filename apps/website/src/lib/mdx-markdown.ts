import { CLAUDE_DIRECTORY_URL } from "@bondery/helpers";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import type { LLMsOptions } from "fumadocs-core/mdx-plugins/remark-llms";
import { replaceSource, type Stringifier } from "fumadocs-core/mdx-plugins/stringifier";
import type { Nodes, Root } from "mdast";

const MARKDOWN_HEADING_WITH_ANCHOR_RE = /^#{1,6}\s+(?<group1>.+?)(?:\s+\[#[^\]]*\])?\s*$/mu;
/**
 * Compile-time Markdown forms for docs MDX components.
 *
 * Fumadocs slices the processed Markdown from the authored source. `remarkDocsMarkdown`
 * (in `source.config.ts`) records a replacement for each component here, and
 * `filterDocsComponent` (in `src/lib/collections.ts`) selects what else stays.
 *
 * These components are client modules, so `renderToMarkdown` cannot run them on
 * the server. Their props are static in MDX, so stringify them here instead of
 * leaking JSX into the agent-facing Markdown.
 */

type FilterElement = NonNullable<LLMsOptions["filterElement"]>;
type SourceFile = Parameters<typeof replaceSource>[0];

type JsxNode = {
  attributes?: { name?: string | null; type: string; value?: unknown }[];
  children?: Nodes[];
  name?: string | null;
  type: string;
};

function asJsx(node: { type: string }): JsxNode | undefined {
  if (node.type !== "mdxJsxFlowElement" && node.type !== "mdxJsxTextElement") {
    return undefined;
  }
  return node as JsxNode;
}

function stringAttribute(node: JsxNode, name: string): string | undefined {
  const found = node.attributes?.find(
    (attr) => attr.name === name && attr.type === "mdxJsxAttribute",
  );
  return typeof found?.value === "string" ? found.value : undefined;
}

type EstreeNode = {
  expressions?: unknown[];
  quasis?: { value?: { cooked?: unknown } }[];
  type?: string;
  value?: unknown;
};

type ExpressionAttributeValue = {
  data?: { estree?: { body?: { expression?: EstreeNode; type?: string }[] } };
};

/**
 * Pulls a static string out of an MDX expression attribute, e.g. ``posix={`a b`}``.
 * Only an empty-substitution template literal or a string literal qualifies.
 */
function expressionAttribute(node: JsxNode, name: string): string | undefined {
  const found = node.attributes?.find(
    (attr) => attr.name === name && attr.type === "mdxJsxAttribute",
  );
  if (!found) {
    return undefined;
  }

  const statement = (found.value as ExpressionAttributeValue | undefined)?.data?.estree?.body?.[0];
  const expression = statement?.type === "ExpressionStatement" ? statement.expression : undefined;

  if (expression?.type === "Literal" && typeof expression.value === "string") {
    return expression.value;
  }

  if (expression?.type === "TemplateLiteral" && (expression.expressions?.length ?? 0) === 0) {
    const cooked = expression.quasis?.[0]?.value?.cooked;
    return typeof cooked === "string" ? cooked : undefined;
  }

  return undefined;
}

/** Attribute text for either a quoted literal or a static expression. */
function attributeText(node: JsxNode, name: string): string | undefined {
  return stringAttribute(node, name) ?? expressionAttribute(node, name);
}

/** Markdown of everything inside an element, with nested components already replaced. */
function flow(source: Stringifier, node: JsxNode): string {
  return source
    .inner(node as Nodes)
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function indent(text: string, size: number): string {
  const pad = " ".repeat(size);
  return text
    .split("\n")
    .map((line) => (line.length === 0 ? line : pad + line))
    .join("\n");
}

/**
 * A numbered list item cannot hold a Markdown heading, so a leading heading in a
 * step becomes a bold line. Without this, `## Title` breaks the list.
 */
function stepBody(source: Stringifier, node: JsxNode): string {
  const body = flow(source, node);
  const heading = MARKDOWN_HEADING_WITH_ANCHOR_RE.exec(body);

  if (heading?.index !== 0) {
    return body;
  }

  return `**${heading[1] ?? ""}**${body.slice(heading[0].length)}`;
}

/** One linked list item, the Markdown form of a card. */
function bullet(title: string, href: string, description?: string): string {
  const label = `[${title}](${href})`;
  return description ? `- ${label}: ${description}` : `- ${label}`;
}

/** `<Card>` becomes a list item, so every card stays reachable as a link. */
function cardMarkdown(node: JsxNode, source: Stringifier): string | undefined {
  const title = stringAttribute(node, "title");
  const href = stringAttribute(node, "href");
  if (!title || !href) {
    return undefined;
  }

  const body = flow(source, node) || stringAttribute(node, "description");
  return `${bullet(title, href, body)}\n`;
}

/** `<Step>` without a `<Steps>` parent still reads as one numbered item. */
function stepMarkdown(node: JsxNode, source: Stringifier): string {
  const body = stepBody(source, node).replace(/\n(?!\n)/gu, "\n   ");
  return `\n1. ${body}\n`;
}

/** `<Steps>` re-numbers its `<Step>` children. */
function stepsMarkdown(node: JsxNode, source: Stringifier): string {
  const items: string[] = [];

  for (const [index, child] of (node.children ?? []).entries()) {
    const step = asJsx(child);
    if (step?.name !== "Step") {
      continue;
    }
    const body = stepBody(source, step).replace(/\n(?!\n)/gu, "\n   ");
    items.push(`${index + 1}. ${body}`);
  }

  if (items.length === 0) {
    return `\n${flow(source, node)}\n\n`;
  }

  return `\n${items.join("\n")}\n\n`;
}

/** `<Callout>` becomes a blockquote led by its title or severity. */
function calloutMarkdown(node: JsxNode, source: Stringifier): string {
  const title = stringAttribute(node, "title");
  const warn = stringAttribute(node, "type") === "warn";
  const body = flow(source, node);
  const inner = body.length > 0 ? body.split("\n") : [];

  if (inner.length > 0) {
    inner.unshift("");
  }

  const quoted = [`> **${title ?? (warn ? "Warning" : "Note")}**`];
  for (const line of inner) {
    quoted.push(line.length === 0 ? ">" : `> ${line}`);
  }

  return `\n${quoted.join("\n")}\n\n`;
}

/** `<Accordion>` keeps its title as a heading, so collapsed text stays searchable. */
function accordionMarkdown(node: JsxNode, source: Stringifier): string {
  const title = stringAttribute(node, "title");
  const body = flow(source, node);

  if (!title) {
    return `\n${body}\n\n`;
  }

  return `\n### ${title}\n\n${body}\n\n`;
}

/** `<File>` and `<Folder>` become a nested list of paths. */
function fileMarkdown(node: JsxNode): string | undefined {
  const name = stringAttribute(node, "name");
  return name ? `\n- \`${name}\`` : undefined;
}

function folderMarkdown(node: JsxNode, source: Stringifier): string | undefined {
  const name = stringAttribute(node, "name");
  const body = flow(source, node);

  if (!name) {
    return `\n${body}`;
  }

  return body.length > 0 ? `\n- \`${name}\`\n${indent(body, 2)}` : `\n- \`${name}\``;
}

/** Static container: render children only. */
function containerMarkdown(node: JsxNode, source: Stringifier): string {
  return `\n${flow(source, node)}\n\n`;
}

/** A Markdown code fence is at least three backticks. */
const MIN_CODE_FENCE_LENGTH = 3;

/** Fences code for Markdown, widening the fence past any backtick run inside it. */
function fencedBlock(code: string, language: string): string {
  const runs = [...code.matchAll(/`+/gu)].map((match) => match[0].length);
  const marker = "`".repeat(Math.max(MIN_CODE_FENCE_LENGTH, ...runs.map((length) => length + 1)));
  return `${marker}${language}\n${code}\n${marker}`;
}

function trimmedAttribute(node: JsxNode, name: string): string | undefined {
  const value = attributeText(node, name)?.trim();
  return value ? value : undefined;
}

/**
 * `<PlatformCode>` keeps every variant as a labeled fenced block, so the agent-facing
 * Markdown holds the Windows command too and not only the `posix` shortcut.
 */
function platformCodeMarkdown(node: JsxNode): string | undefined {
  const shared = trimmedAttribute(node, "posix");
  const variants: { code: string | undefined; label: string; language: string }[] = [
    {
      code: trimmedAttribute(node, "windows"),
      label: "Windows (PowerShell)",
      language: "powershell",
    },
    { code: trimmedAttribute(node, "macos") ?? shared, label: "macOS", language: "bash" },
    { code: trimmedAttribute(node, "linux") ?? shared, label: "Linux", language: "bash" },
  ];

  const blocks: string[] = [];
  for (const variant of variants) {
    if (variant.code) {
      blocks.push(`**${variant.label}**\n\n${fencedBlock(variant.code, variant.language)}`);
    }
  }

  return blocks.length > 0 ? `\n${blocks.join("\n\n")}\n\n` : undefined;
}

/** Link tile with a fixed target, so its URL stays visible to agents. */
function bonderyRepoMarkdown(): string {
  return `${bullet(
    docs.Repo.Title,
    "https://github.com/usebondery/bondery",
    docs.Repo.Description,
  )}\n`;
}

/** Link tile with a fixed target, so the connector URL stays visible to agents. */
function claudeConnectorMarkdown(): string {
  return `${bullet(
    docs.ClaudeConnector.Title,
    CLAUDE_DIRECTORY_URL,
    docs.ClaudeConnector.Description,
  )}\n`;
}

const HANDLERS = new Map<string, (node: JsxNode, source: Stringifier) => string | undefined>([
  ["Card", cardMarkdown],
  ["Cards", containerMarkdown],
  ["Step", stepMarkdown],
  ["Steps", stepsMarkdown],
  ["Callout", calloutMarkdown],
  ["Accordion", accordionMarkdown],
  ["Accordions", containerMarkdown],
  ["File", fileMarkdown],
  ["Folder", folderMarkdown],
  ["Files", containerMarkdown],
  ["BonderyRepo", bonderyRepoMarkdown],
  ["ClaudeConnector", claudeConnectorMarkdown],
  ["PlatformCode", platformCodeMarkdown],
]);

/**
 * Components that resolve data at request time. They carry no build-time props,
 * so drop the tag instead of emitting an empty JSX element.
 */
const RUNTIME_COMPONENTS = new Set(["ApiErrorsIndex", "ChangelogIndex", "OpenAPIPage"]);

/** Records the Markdown form of every docs component in the tree. */
function recordComponents(nodes: Nodes[], file: SourceFile): void {
  for (const node of nodes) {
    const jsx = asJsx(node);
    const handler = jsx?.name ? HANDLERS.get(jsx.name) : undefined;

    if (jsx && handler) {
      // A component without the props its form needs keeps its content only.
      replaceSource(file, node, (source) => handler(jsx, source) ?? flow(source, jsx), "markdown");
    }

    if ("children" in node) {
      recordComponents(node.children, file);
    }
  }
}

/** Remark plugin: gives docs components a Markdown form in the agent-facing output. */
function remarkDocsMarkdown() {
  return (tree: Root, file: SourceFile) => {
    recordComponents(tree.children, file);
  };
}

/** `true` for `{/* … *\/}`: an expression with no code in it. */
function isComment(node: Nodes): boolean {
  if (node.type !== "mdxFlowExpression" && node.type !== "mdxTextExpression") {
    return false;
  }
  return node.data?.estree?.body.length === 0;
}

/**
 * `filterElement` hook: keep regular nodes and the forms `remarkDocsMarkdown` recorded,
 * drop comments and components with no static form, and unwrap any other element.
 */
const filterDocsComponent: FilterElement = (node) => {
  if (isComment(node)) {
    return false;
  }

  const jsx = asJsx(node);
  if (!jsx?.name || HANDLERS.has(jsx.name)) {
    return true;
  }

  return RUNTIME_COMPONENTS.has(jsx.name) ? false : "children-only";
};

export { bullet, filterDocsComponent, remarkDocsMarkdown };
