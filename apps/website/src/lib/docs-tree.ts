import type * as PageTree from "fumadocs-core/page-tree";

const DOCS_SECTION_RE = /^\/docs\/(?<group1>[^/]+)/u;
type TabKey = "product" | "selfhost" | "integrate" | "develop";

const TAB_SLUGS: Record<TabKey, Set<string>> = {
  develop: new Set(["contributing"]),
  integrate: new Set(["api"]),
  product: new Set([
    "index",
    "getting-started",
    "apps",
    "bondery",
    "concepts",
    "getting-help-and-troubleshooting",
    "roadmap",
    "changelog",
  ]),
  selfhost: new Set(["deploy"]),
};

function getActiveTabKey(pathname: string): TabKey {
  if (pathname.startsWith("/docs/deploy")) {
    return "selfhost";
  }
  if (pathname.startsWith("/docs/api")) {
    return "integrate";
  }
  if (pathname.startsWith("/docs/contributing")) {
    return "develop";
  }
  return "product";
}

/** First URL anywhere under a folder, so nested groups still resolve a slug. */
function firstUrl(node: PageTree.Node): string | null {
  if (node.type === "page") {
    return node.url;
  }
  if (node.type !== "folder") {
    return null;
  }
  const own = node.index?.url;
  if (own) {
    return own;
  }
  for (const child of node.children) {
    const url = firstUrl(child);
    if (url) {
      return url;
    }
  }
  return null;
}

function nodeSlug(node: PageTree.Node): string | null {
  if (node.type === "separator") {
    return null;
  }

  const url = firstUrl(node);

  if (!url) {
    return null;
  }
  if (url === "/docs") {
    return "index";
  }

  const match = url.match(DOCS_SECTION_RE);
  return match?.[1] ?? null;
}

function nodeAllowed(node: PageTree.Node, allowed: Set<string>): boolean {
  const slug = nodeSlug(node);
  return slug !== null && allowed.has(slug);
}

function filterChildren(children: PageTree.Node[], allowed: Set<string>): PageTree.Node[] {
  const kept: PageTree.Node[] = [];

  for (const node of children) {
    if (node.type === "separator") {
      const nextContent = children
        .slice(children.indexOf(node) + 1)
        .find((item) => item.type !== "separator");
      if (nextContent && nodeAllowed(nextContent, allowed)) {
        kept.push(node);
      }
      continue;
    }

    if (node.type === "folder") {
      if (nodeAllowed(node, allowed)) {
        kept.push(node);
      }
      continue;
    }

    if (nodeAllowed(node, allowed)) {
      kept.push(node);
    }
  }

  return kept;
}

/**
 * The section picker already names the tab. When one folder is the whole tab, its pages take its
 * place, so the sidebar does not repeat the section name in a row below the picker.
 */
function unwrapOnlyFolder(nodes: PageTree.Node[]): PageTree.Node[] {
  const [only, ...rest] = nodes;
  return only?.type === "folder" && rest.length === 0 ? only.children : nodes;
}

function filterPageTreeForTab(tree: PageTree.Root, tabKey: TabKey): PageTree.Root {
  return {
    ...tree,
    $id: `${tree.$id ?? "root"}-${tabKey}`,
    children: unwrapOnlyFolder(filterChildren(tree.children, TAB_SLUGS[tabKey])),
  };
}

function filterPageTreeForPathname(tree: PageTree.Root, pathname: string): PageTree.Root {
  return filterPageTreeForTab(tree, getActiveTabKey(pathname));
}

export { filterPageTreeForPathname, filterPageTreeForTab, getActiveTabKey };
