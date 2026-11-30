"use client";

import { Tabs as MantineTabs, Scroller } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";

interface TabItem {
  /** Panel content. Only the open panel is in the DOM unless `keepMounted` is set. */
  content: ReactNode;
  /** Icon shown left of the label. */
  icon?: ReactNode;
  label: string;
  value: string;
}

interface TabsProps {
  /** Tab value to open first when uncontrolled. */
  defaultValue?: string;
  items: TabItem[];
  /** Keep inactive panels mounted. Defaults to false, so only the open panel is in the DOM. */
  keepMounted?: boolean;
  onChange?: (value: string) => void;
  /** Controlled tab value. */
  value?: string | null;
}

/**
 * Scrollable tabs for page sections, detail views and modal steps. The tab list sits in
 * Mantine's `Scroller`: when the tabs do not fit, it scrolls sideways, shows edge fades with
 * arrow buttons, and labels stay on one line. `PlatformTabs` builds on this for per-platform
 * instructions; use this for every other tab strip.
 */
function Tabs({
  defaultValue,
  items,
  keepMounted = false,
  onChange,
  value,
}: TabsProps): ReactElement {
  return (
    <MantineTabs
      classNames={{ list: "appTabsList", tab: "appTabsTab" }}
      defaultValue={defaultValue}
      keepMounted={keepMounted}
      onChange={(next) => {
        if (next !== null) {
          onChange?.(next);
        }
      }}
      value={value}
    >
      <Scroller classNames={{ content: "appTabsScrollerContent" }}>
        <MantineTabs.List>
          {items.map((item) => (
            <MantineTabs.Tab key={item.value} leftSection={item.icon} value={item.value}>
              {item.label}
            </MantineTabs.Tab>
          ))}
        </MantineTabs.List>
      </Scroller>
      {items.map((item) => (
        <MantineTabs.Panel key={item.value} pt="md" value={item.value}>
          {item.content}
        </MantineTabs.Panel>
      ))}
    </MantineTabs>
  );
}

export { type TabItem, Tabs, type TabsProps };
