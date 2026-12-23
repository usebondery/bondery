"use client";

import { DOCS_ICONS, getSimpleIcon, isDocsIconName, isSimpleIconName } from "@/lib/docs-icons";

type DocsIconProps = {
  /**
   * A Tabler name without the `Icon` prefix, for example `Server`, or a Simple Icons name
   * with the `si:` prefix, for example `si:Protonmail`.
   */
  name: string;
  size?: number;
};

/**
 * Icon for a docs navigation name. A Tabler icon is a stroked outline. A Simple Icons logo
 * is one filled path that takes the text colour, so it sits in the sidebar like the outline
 * icons beside it. An unknown name throws. `resolveDocsIcon` checks every name when the
 * Fumadocs loader builds the page tree, so this throw is a second guard, not the first.
 */
export function DocsIcon({ name, size = 18 }: DocsIconProps) {
  if (!isDocsIconName(name)) {
    throw new Error(
      `Unknown docs icon "${name}". Add it to DOCS_ICONS or SIMPLE_ICONS in docs-icons.ts.`,
    );
  }

  if (isSimpleIconName(name)) {
    return (
      <svg
        aria-hidden="true"
        fill="currentColor"
        focusable="false"
        height={size}
        viewBox="0 0 24 24"
        width={size}
      >
        <path d={getSimpleIcon(name).path} />
      </svg>
    );
  }

  const Icon = DOCS_ICONS[name];

  return <Icon size={size} stroke={1.7} />;
}
