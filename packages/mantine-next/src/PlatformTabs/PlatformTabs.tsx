"use client";

import type { BrandMarkName } from "@bondery/branding";
import { useOs } from "@mantine/hooks";
import { type ReactElement, type ReactNode, useState } from "react";
import { BrandMark } from "#BrandMark/index.js";
import {
  type PlatformTabOsDefaults,
  resolvePlatformTab,
} from "#PlatformTabs/resolvePlatformTab.js";
import { type TabItem, Tabs } from "#Tabs/index.js";

interface PlatformTabItem {
  /** Panel content. Only the open panel is in the DOM. */
  content: ReactNode;
  /** Icon shown when there is no `mark`. */
  icon?: ReactNode;
  label: string;
  /** Brand mark shown left of the label. Wins over `icon`. */
  mark?: BrandMarkName;
  value: string;
}

interface PlatformTabsProps {
  /** Tab value to open first. Outranks `osDefault`. */
  defaultValue?: string;
  items: PlatformTabItem[];
  /** Cap the tabs block and scroll only the panel area. See `Tabs`. */
  maxHeight?: string | number;
  onChange?: (value: string) => void;
  /** Maps a detected OS to the tab it should open. Applied after mount. */
  osDefault?: PlatformTabOsDefaults;
  /** Controlled tab value. */
  value?: string;
}

function tabItem(item: PlatformTabItem): TabItem {
  return {
    content: item.content,
    icon: item.mark ? <BrandMark name={item.mark} /> : item.icon,
    label: item.label,
    value: item.value,
  };
}

/**
 * Tabs for per-platform instructions. Each tab shows a brand mark left of its label, on the
 * shared scrollable `Tabs` list.
 *
 * With no `value` and no `defaultValue`, the first open tab follows `osDefault`. The
 * OS is known only after mount, so the first paint shows the first tab and the tab
 * for the reader's OS opens right after, as `CodeBlock` does.
 */
function PlatformTabs({
  defaultValue,
  items,
  onChange,
  osDefault,
  maxHeight,
  value,
}: PlatformTabsProps): ReactElement {
  const os = useOs();
  const [pickedValue, setPickedValue] = useState<string | null>(null);

  const activeValue = resolvePlatformTab({
    defaultValue,
    itemValues: items.map((item) => item.value),
    os,
    osDefault,
    pickedValue: value ?? pickedValue,
  });

  function handleChange(next: string) {
    setPickedValue(next);
    onChange?.(next);
  }

  return (
    <Tabs
      items={items.map(tabItem)}
      maxHeight={maxHeight}
      onChange={handleChange}
      value={activeValue}
    />
  );
}

export { type PlatformTabItem, PlatformTabs, type PlatformTabsProps };
