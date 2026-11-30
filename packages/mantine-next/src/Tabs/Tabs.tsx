"use client";

import { Box, Tabs as MantineTabs, ScrollArea, Scroller } from "@mantine/core";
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
  /**
   * Cap the tabs block at this height. The tab list stays fixed and only the panel area
   * scrolls inside the remaining height. Short content keeps its natural height. Use it in a
   * modal body that must not grow a second scrollbar of its own.
   */
  maxHeight?: string | number;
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
  maxHeight,
  onChange,
  value,
}: TabsProps): ReactElement {
  const panels = items.map((item) => (
    <MantineTabs.Panel key={item.value} pt="md" value={item.value}>
      {item.content}
    </MantineTabs.Panel>
  ));
  const isHeightCapped = maxHeight !== undefined;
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
      style={
        isHeightCapped
          ? { display: "flex", flexDirection: "column", maxHeight, minHeight: 0 }
          : undefined
      }
      value={value}
    >
      <Scroller
        classNames={{ content: "appTabsScrollerContent" }}
        style={isHeightCapped ? { flexShrink: 0 } : undefined}
      >
        <MantineTabs.List>
          {items.map((item) => (
            <MantineTabs.Tab key={item.value} leftSection={item.icon} value={item.value}>
              {item.label}
            </MantineTabs.Tab>
          ))}
        </MantineTabs.List>
      </Scroller>
      {isHeightCapped ? (
        <Box style={{ display: "flex", flex: "1 1 auto", flexDirection: "column", minHeight: 0 }}>
          <ScrollArea.Autosize mah="100%" style={{ flex: "1 1 auto", minHeight: 0 }} type="auto">
            {panels}
          </ScrollArea.Autosize>
        </Box>
      ) : (
        panels
      )}
    </MantineTabs>
  );
}

export { type TabItem, Tabs, type TabsProps };
