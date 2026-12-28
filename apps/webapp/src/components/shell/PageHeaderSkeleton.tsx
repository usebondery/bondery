import { Box, Flex, Group, Skeleton } from "@mantine/core";
import classes from "./PageHeader.module.css";

const styles = {
  controls: classes["controls"] ?? "",
};

interface PageHeaderSkeletonProps {
  /** Width in px of the `controls` slot, such as a SegmentedControl. */
  controlsWidth?: number;
  /** The page has a kebab menu at the end of the title row, from `sm` up. */
  hasMenu?: boolean;
  /** Width in px of the primary action button. */
  primaryActionWidth?: number;
  /** Width in px of the secondary action button. */
  secondaryActionWidth?: number;
}

/**
 * Layout-matched skeleton for PageHeader, so nothing moves when the real header renders.
 * A phone shows no action placeholders, because the actions float outside the header there.
 */
export function PageHeaderSkeleton({
  controlsWidth,
  hasMenu = false,
  primaryActionWidth,
  secondaryActionWidth,
}: PageHeaderSkeletonProps) {
  return (
    <Flex
      align={{ base: "stretch", sm: "center" }}
      direction={{ base: "column", sm: "row" }}
      gap="sm"
      mb={{ base: "md", sm: "xl" }}
    >
      <Group flex={1} gap="sm" mih={{ base: "2rem", sm: "2.25rem" }} wrap="nowrap">
        <Skeleton height={28} radius="sm" width={28} />
        <Skeleton height={28} radius="sm" width={160} />
        {hasMenu ? (
          <Skeleton height={44} ms="auto" radius="md" visibleFrom="sm" width={44} />
        ) : null}
      </Group>

      {controlsWidth ? (
        <Box className={styles.controls}>
          <Skeleton height={36} radius="sm" width={controlsWidth} />
        </Box>
      ) : null}

      {primaryActionWidth || secondaryActionWidth ? (
        <Group gap="sm" visibleFrom="sm" wrap="nowrap">
          {secondaryActionWidth ? (
            <Skeleton height={42} radius="sm" width={secondaryActionWidth} />
          ) : null}
          {primaryActionWidth ? (
            <Skeleton height={42} radius="sm" width={primaryActionWidth} />
          ) : null}
        </Group>
      ) : null}
    </Flex>
  );
}
