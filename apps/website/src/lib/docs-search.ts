import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};

type DocsSearchResult = {
  breadcrumbs?: string[];
  content: string;
  id: string;
  type: "page" | "heading" | "text";
  url: string;
};

type DocsSearchTab = "develop" | "integrate" | "product" | "selfhost";

const TAB_TITLES: Record<DocsSearchTab, string> = {
  develop: docs.Tabs.Develop,
  integrate: docs.Tabs.Integrate,
  product: docs.Tabs.Product,
  selfhost: docs.Tabs.SelfHost,
};

type DocsSearchAction = {
  description?: string;
  id: string;
  label: string;
  url: string;
};

type DocsSearchGroup = {
  actions: DocsSearchAction[];
  group: string;
};

const TAB_ORDER: readonly DocsSearchTab[] = ["product", "selfhost", "integrate", "develop"];

/** A `|` that separates cells, not an escaped one inside a cell. */
const CELL_SEPARATOR_RE = /(?<!\\)\|/u;

function tableCells(line: string): string[] {
  return line
    .split(CELL_SEPARATOR_RE)
    .slice(1, -1)
    .map((cell) => cell.replaceAll("\\|", "|").trim());
}

/**
 * Text of a hit. The search API returns a table row as a Markdown table of the header and
 * that row, which reads as `Header: cell` pairs here. Any other hit is already text.
 */
function resultText(content: string): string {
  const [header, , row, ...rest] = content.trim().split("\n");
  if (!header?.startsWith("|") || !row?.startsWith("|") || rest.length > 0) {
    return content;
  }

  const names = tableCells(header);
  return tableCells(row)
    .map((cell, index) => (names[index] ? `${names[index]}: ${cell}` : cell))
    .join(" · ");
}

function docsPathname(url: string): string {
  if (url.startsWith("/")) {
    return url;
  }

  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function tabForDocsUrl(url: string): DocsSearchTab {
  const path = docsPathname(url);

  if (path.startsWith("/docs/deploy")) {
    return "selfhost";
  }
  if (path.startsWith("/docs/api")) {
    return "integrate";
  }
  if (path.startsWith("/docs/contributing")) {
    return "develop";
  }

  return "product";
}

function actionForResult(result: DocsSearchResult): DocsSearchAction {
  const pageLabel = result.type === "page";
  const label = pageLabel ? resultText(result.content) : (result.breadcrumbs?.[0] ?? result.url);

  if (pageLabel) {
    return {
      id: result.id,
      label,
      url: result.url,
    };
  }

  return {
    description: resultText(result.content),
    id: result.id,
    label,
    url: result.url,
  };
}

function toSearchGroups(results: DocsSearchResult[]): DocsSearchGroup[] {
  const grouped = new Map<DocsSearchTab, DocsSearchAction[]>();

  for (const result of results) {
    const tab = tabForDocsUrl(result.url);
    const actions = grouped.get(tab);
    const action = actionForResult(result);

    if (actions) {
      actions.push(action);
    } else {
      grouped.set(tab, [action]);
    }
  }

  return TAB_ORDER.flatMap((tab) => {
    const actions = grouped.get(tab);
    if (!actions || actions.length === 0) {
      return [];
    }

    return [{ actions, group: TAB_TITLES[tab] }];
  });
}

export type { DocsSearchAction, DocsSearchGroup, DocsSearchResult, DocsSearchTab };
export { resultText, tabForDocsUrl, toSearchGroups };
