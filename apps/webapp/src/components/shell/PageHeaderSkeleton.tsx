import { Box, Flex, Group, Skeleton } from "@mantine/core";
import classes from "./PageHeader.module.css";
import { PhoneTitleBar } from "./PhoneTitleBar";

const styles = {
  controls: classes["controls"] ?? "",
  header: classes["header"] ?? "",
};

interface PageHeaderSkeletonProps {
  /** Width in px of the `controls` slot, such as a SegmentedControl. */
  controlsWidth?: number;
  /** The page has a kebab menu after the page actions, from `sm` up. */
  hasMenu?: boolean;
  /** The page keeps the logo in the phone top bar. Same as `phoneLogo` of `PageHeader`. */
  phoneLogo?: boolean;
  /** Width in px of the primary action button. */
  primaryActionWidth?: number;
  /** Width in px of the secondary action button. */
  secondaryActionWidth?: number;
}

/**
 * Layout-matched skeleton for PageHeader, so nothing moves when the real header renders.
 * A phone shows the title placeholder in the shell top bar, and no action placeholders, because the
 * actions float outside the header there.
 */
export function PageHeaderSkeleton({
  controlsWidth,
  hasMenu = false,
  phoneLogo = false,
  primaryActionWidth,
  secondaryActionWidth,
}: PageHeaderSkeletonProps) {
  const titleRow = (
    <>
      <Skeleton height={28} radius="sm" visibleFrom="sm" width={28} />
      <Skeleton h={{ base: 24, sm: 28 }} radius="sm" width={160} />
    </>
  );

  return (
    <Flex
      align={{ base: "stretch", sm: "center" }}
      className={styles.header}
      data-controls={controlsWidth ? true : undefined}
      direction={{ base: "column", sm: "row" }}
      gap="sm"
      mb="xl"
    >
      {phoneLogo ? (
        <Group flex={1} gap="sm" mih="2.25rem" visibleFrom="sm" wrap="nowrap">
          {titleRow}
        </Group>
      ) : (
        <PhoneTitleBar>{titleRow}</PhoneTitleBar>
      )}

      {controlsWidth ? (
        <Box className={styles.controls}>
          <Skeleton height={36} radius="xl" width={controlsWidth} />
        </Box>
      ) : null}

      {primaryActionWidth || secondaryActionWidth || hasMenu ? (
        <Group gap="sm" visibleFrom="sm" wrap="nowrap">
          {secondaryActionWidth ? (
            <Skeleton height={42} radius="sm" width={secondaryActionWidth} />
          ) : null}
          {primaryActionWidth ? (
            <Skeleton height={42} radius="sm" width={primaryActionWidth} />
          ) : null}
          {hasMenu ? <Skeleton height={44} radius="md" width={44} /> : null}
        </Group>
      ) : null}
    </Flex>
  );
}
