import { Group, Paper, SimpleGrid, Skeleton, Stack } from "@mantine/core";
import { PageHeaderSkeleton } from "@/components/shell/PageHeaderSkeleton";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { GROUPS_GRID_PROPS } from "./groupsGrid";

/** Skeleton for one GroupCard: emoji, name, people count and avatar row. */
export function GroupCardSkeleton({ opacity = 1 }: { opacity?: number }) {
  return (
    <Paper mih={172} p="md" radius="lg" style={{ opacity }} withBorder>
      <Skeleton height={36} radius="md" width={36} />
      <Skeleton height={16} mt="md" radius="sm" width="70%" />
      <Skeleton height={12} mt="xs" radius="sm" width="40%" />
      <Group gap={-8} mt="md">
        <Skeleton height={26} radius="xl" width={26} />
        <Skeleton height={26} radius="xl" width={26} />
        <Skeleton height={26} radius="xl" width={26} />
      </Group>
    </Paper>
  );
}

/**
 * Full-page skeleton for the Groups page.
 * Mirrors: PageHeader (New Group button) + Paper (count + sort) + SimpleGrid of cards.
 */
export function GroupsPageSkeleton() {
  const opacities = [1, 1, 0.9, 0.85, 0.75, 0.65];

  return (
    <PageWrapper>
      {/* Header: Create New Group button (~155px) */}
      <PageHeaderSkeleton primaryActionWidth={155} />

      <Paper p="md" radius="md" shadow="sm" withBorder>
        <Stack gap="md">
          {/* Toolbar: count + sort menu */}
          <Group justify="space-between">
            <Skeleton height={14} radius="sm" width={60} />
            <Skeleton height={36} radius="sm" width={110} />
          </Group>

          <SimpleGrid
            {...GROUPS_GRID_PROPS}
            style={{
              maskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
            }}
          >
            {Array.from({ length: opacities.length }, (_, slot) => slot).map((slot) => (
              <GroupCardSkeleton key={slot} opacity={opacities[slot] ?? 1} />
            ))}
          </SimpleGrid>
        </Stack>
      </Paper>
    </PageWrapper>
  );
}
