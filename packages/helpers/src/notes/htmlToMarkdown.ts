/**
 * Converts Tiptap-serialized HTML to a Markdown string.
 *
 * Cheerio parses the fragment, so React Native, Node.js, and browsers share one
 * tree walk and no regular expression tries to match tags.
 *
 * Handles the full set of marks/nodes used by the notes editor:
 * headings (h1-h3), paragraphs, bold, italic, underline, strikethrough,
 * highlights, inline code, links, ordered + unordered + task lists,
 * blockquotes, horizontal rules, line breaks, and @mention spans
 * (`[@Name](bp://person/ID)` when a label is present).
 *
 * Entity references use the unified `[[bp:type:id]]` wire format.
 *
 * @param html - Raw HTML string from editor.getHTML()
 * @returns Markdown string
 */
import * as cheerio from "cheerio";

type HtmlNode = {
  attribs?: Record<string, string>;
  children?: HtmlNode[];
  data?: string;
  name?: string;
  type: string;
};

const TRUE_RE = /^(?<group1>true|1)$/iu;
const LEADING_AT_RE = /^@/u;
const CLOSE_BRACKET_RE = /\]/gu;
const EXCESS_BLANK_LINES_RE = /\n{3,}/gu;

function isTag(node: HtmlNode): boolean {
  return node.type === "tag";
}

function childrenOf(node: HtmlNode): HtmlNode[] {
  return Array.isArray(node.children) ? node.children : [];
}

function serializeChildren($: cheerio.CheerioAPI, nodes: HtmlNode[]): string {
  return nodes.map((node) => serializeNode($, node)).join("");
}

function plainText($: cheerio.CheerioAPI, node: HtmlNode): string {
  return $(node as never).text();
}

function mentionToMarkdown($: cheerio.CheerioAPI, el: HtmlNode): string {
  const id = el.attribs?.["data-id"];
  if (!id) {
    return "";
  }
  const labelAttr = el.attribs?.["data-label"]?.trim();
  const inner = $(el as never)
    .text()
    .replace(LEADING_AT_RE, "")
    .trim();
  const label = labelAttr || inner;
  if (!label) {
    return `[[bp:person:${id}]]`;
  }
  return `[@${label.replace(CLOSE_BRACKET_RE, "")}](bp://person/${id})`;
}

function listItems(el: HtmlNode): HtmlNode[] {
  return childrenOf(el).filter((child) => isTag(child) && child.name === "li");
}

function serializeSpan($: cheerio.CheerioAPI, node: HtmlNode, inner: string): string {
  const type = node.attribs?.["data-type"];
  if (type === "mention") {
    return mentionToMarkdown($, node);
  }
  if (type === "inline-date") {
    const timestamp = node.attribs?.["data-timestamp"];
    return timestamp ? `[[bp:date:${timestamp}]]` : "";
  }
  const style = node.attribs?.["style"];
  if (style) {
    return `<span style="${style}">${$(node as never).html() ?? ""}</span>`;
  }
  return inner;
}

function serializeList($: cheerio.CheerioAPI, node: HtmlNode, ordered: boolean): string {
  const items = listItems(node);
  if (!ordered && node.attribs?.["data-type"] === "taskList") {
    const rows = items.map((item) => {
      const checked = TRUE_RE.test(item.attribs?.["data-checked"] ?? "");
      return `- [${checked ? "x" : " "}] ${plainText($, item).trim()}`;
    });
    return `${rows.join("\n")}\n\n`;
  }
  const rows = items.map((item, index) =>
    ordered ? `${index + 1}. ${plainText($, item).trim()}` : `- ${plainText($, item).trim()}`,
  );
  return `${rows.join("\n")}\n\n`;
}

function serializeMark(tag: string, inner: string): string | null {
  switch (tag) {
    case "strong":
    case "b":
      return `**${inner}**`;
    case "em":
    case "i":
      return `_${inner}_`;
    case "s":
      return `~~${inner}~~`;
    case "u":
      return `<u>${inner}</u>`;
    case "mark":
      return `==${inner}==`;
    case "code":
      return `\`${inner}\``;
    default:
      return null;
  }
}

function serializeNode($: cheerio.CheerioAPI, node: HtmlNode): string {
  if (node.type === "text") {
    return node.data ?? "";
  }
  if (!isTag(node) || !node.name) {
    return "";
  }

  const tag = node.name.toLowerCase();
  const inner = serializeChildren($, childrenOf(node));
  const marked = serializeMark(tag, inner);
  if (marked !== null) {
    return marked;
  }

  switch (tag) {
    case "span":
      return serializeSpan($, node, inner);
    case "h1":
      return `# ${plainText($, node)}\n\n`;
    case "h2":
      return `## ${plainText($, node)}\n\n`;
    case "h3":
      return `### ${plainText($, node)}\n\n`;
    case "a":
      return `[${inner}](${node.attribs?.["href"] ?? ""})`;
    case "ul":
      return serializeList($, node, false);
    case "ol":
      return serializeList($, node, true);
    case "blockquote": {
      const text = plainText($, node).trim();
      return `${text
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n")}\n\n`;
    }
    case "hr":
      return "---\n\n";
    case "br":
      return "\n";
    case "p": {
      const content = inner.trim();
      return content ? `${content}\n\n` : "";
    }
    default:
      return inner;
  }
}

export function htmlToMarkdown(html: string): string {
  if (!html || html === "<p></p>") {
    return "";
  }

  const $ = cheerio.load(html, undefined, false);
  const markdown = serializeChildren($, $.root().contents().toArray() as HtmlNode[]);
  return markdown.replace(EXCESS_BLANK_LINES_RE, "\n\n").trim();
}
