"use client";

import { ScrollArea, type ScrollAreaProps, type ScrollAreaStylesNames } from "@mantine/core";
import type { CSSProperties, ReactElement } from "react";

export interface PageScrollAreaProps extends Omit<ScrollAreaProps, "scrollbars" | "styles"> {
  /** Stop scrolling, for example under an open menu. The content then takes the exact height. */
  locked?: boolean;
  /** Added to the layout styles below. Put the page padding on `content`, so it scrolls too. */
  styles?: Partial<Record<ScrollAreaStylesNames, CSSProperties>>;
}

/**
 * The vertical scroller of a page, a sidebar or a panel, in every Bondery app.
 *
 * It fills the rest of a flex column. The thumb sits on the edge and takes no space, and it shows
 * only when the content overflows. The content is a flex column of at least the full height, so
 * `margin-top: auto` pins a footer and a page can grow.
 */
export function PageScrollArea({
  children,
  locked = false,
  style,
  styles,
  ...props
}: PageScrollAreaProps): ReactElement {
  return (
    <ScrollArea
      offsetScrollbars={false}
      overscrollBehavior="contain"
      type="auto"
      {...props}
      scrollbars="y"
      style={[{ flex: 1, minHeight: 0 }, style]}
      styles={{
        ...styles,
        content: {
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          ...(locked
            ? { height: "100%", minHeight: 0, overflow: "hidden" }
            : { minHeight: "100%" }),
          ...styles?.content,
        },
        viewport: {
          height: "100%",
          // Set overflow here, not through Mantine's scrollbar flag. Locking hides the overflow,
          // which unmounts the auto scrollbar, and the flag it left behind can keep the viewport
          // `hidden` after the lock clears. The page then never scrolls again until a reload.
          overflowX: "hidden",
          overflowY: locked ? "hidden" : "auto",
          ...styles?.viewport,
        },
      }}
    >
      {children}
    </ScrollArea>
  );
}
