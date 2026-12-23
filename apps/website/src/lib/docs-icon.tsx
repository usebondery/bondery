import { createElement, type ReactNode } from "react";
import { DocsIcon } from "@/components/docs/DocsIcon";
import { isDocsIconName } from "@/lib/docs-icons";

/**
 * Turns an `icon` name from page frontmatter or `meta.json` into a sidebar icon.
 * Passed to the Fumadocs loader, which calls it for every page, folder, and
 * separator when it builds the page tree.
 *
 * The name is checked here, not only in `DocsIcon`, so a typo fails at tree build.
 * Docs pages render on request (CSP nonce), so `DocsIcon` would throw only when a
 * visitor loads a page, as an HTTP 500.
 *
 * `createElement` instead of JSX keeps this module loadable by the `tsx --test` runner,
 * which does not compile the `jsx: preserve` setting of the Next.js tsconfig.
 */
export function resolveDocsIcon(icon: string | undefined): ReactNode {
  if (!icon) {
    return undefined;
  }

  if (!isDocsIconName(icon)) {
    throw new Error(
      `Unknown docs icon "${icon}". Add it to DOCS_ICONS or SIMPLE_ICONS in docs-icons.ts.`,
    );
  }

  return createElement(DocsIcon, { name: icon });
}
