import { Box, Flex } from "@mantine/core";
import type { CSSProperties, ReactNode } from "react";
import { PageContainer } from "@/components/page-container";
import { PageTopSpacer } from "@/components/page-top-spacer";

/**
 * Width, centring, and inset for the header pill and the footer pill. The pills
 * are frames around the page. Page content takes its width from `PageContainer`.
 */
const siteFrameProps = {
  maw: 1440,
  mx: "auto",
  w: {
    base: "calc(100% - var(--mantine-spacing-xs) * 2)",
    md: "calc(100% - var(--mantine-spacing-xl) * 2)",
  },
} as const;

interface SiteShellProps {
  children: ReactNode;
  /**
   * Optional left column, for navigation. It shows beside the center from `lg`.
   * Keep a mobile control inside `children` when this column carries navigation.
   */
  left?: ReactNode;
  /** Left track width. Fixed, never shrinks. */
  leftWidth?: string;
  /**
   * Optional right column, for a page table of contents. It shows beside the center from `md`.
   * An empty slot leaves no track and no gap.
   */
  right?: ReactNode;
  /** Right track width. Fixed, never shrinks. */
  rightWidth?: string;
}

function track(width: string): CSSProperties {
  return { flex: "0 0 auto", width };
}

/**
 * Page width, top gap, and up to three columns.
 *
 * The width and side gap come from `PageContainer`, so docs and legal pages line
 * up with the landing page. `children` go in the center column. With no side slots, the center
 * takes the full width. A hidden or empty slot leaves no track and no gap.
 * The shell adds the page gap below the header. A side slot holds its own sticky box.
 * Rows stretch, so a sticky rail has room to move.
 */
function SiteShell({
  children,
  left,
  leftWidth = "17rem",
  right,
  rightWidth = "15rem",
}: SiteShellProps) {
  return (
    <PageContainer data-site-shell="">
      <PageTopSpacer />
      <Flex data-site-shell-body="" gap="xl">
        {left !== undefined ? (
          <Box data-site-shell-left="" style={track(leftWidth)} visibleFrom="lg">
            {left}
          </Box>
        ) : null}
        <Box data-site-shell-main="" flex="1 1 0" mih={0} miw={0}>
          {children}
        </Box>
        {right !== undefined ? (
          <Box data-site-shell-right="" style={track(rightWidth)} visibleFrom="md">
            {right}
          </Box>
        ) : null}
      </Flex>
    </PageContainer>
  );
}

export { SiteShell, siteFrameProps };
