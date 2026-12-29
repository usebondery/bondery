import { Box, Group, Skeleton, Stack } from "@mantine/core";
import type { CSSProperties } from "react";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { PhoneTitleBar } from "@/components/shell/PhoneTitleBar";
import { PeopleTableSkeleton } from "../../../people/components/chrome/peopleSkeletons";
import classes from "./GroupHeader.module.css";

/** Same layout as `GroupHeader`, in gray, because the group color is not known yet. */
function GroupHeaderSkeleton() {
  return (
    <Box
      className={classes["header"]}
      style={{ "--group-header-color": "var(--mantine-color-gray-5)" } as CSSProperties}
    >
      <PhoneTitleBar className={classes["bar"]}>
        <Skeleton height={44} radius="md" width={44} />
      </PhoneTitleBar>
      <Skeleton height={52} radius="md" width={52} />
      <Stack align="inherit" className={classes["text"]} gap="xs">
        <Skeleton height={28} maw="100%" radius="sm" width={220} />
        <Skeleton height={16} maw="100%" radius="sm" width={160} />
      </Stack>
      <Group className={classes["actions"]} gap="sm" visibleFrom="sm" wrap="nowrap">
        <Skeleton height={42} radius="sm" width={140} />
        <Skeleton height={44} radius="md" width={44} />
      </Group>
    </Box>
  );
}

/**
 * Full-page skeleton for the group detail page.
 * Mirrors: GroupHeader + contacts table.
 */
export function GroupDetailPageSkeleton() {
  return (
    <PageWrapper>
      <Stack gap="xl">
        <GroupHeaderSkeleton />
        <PeopleTableSkeleton />
      </Stack>
    </PageWrapper>
  );
}
