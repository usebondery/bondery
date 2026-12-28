import { Flex, Group, Paper, Skeleton, Stack } from "@mantine/core";
import { PageHeaderSkeleton } from "@/components/shell/PageHeaderSkeleton";
import { PageWrapper } from "@/components/shell/PageWrapper";

/**
 * Full-page skeleton for the person detail page (and myself alias).
 * Mirrors: PageHeader + optional recommendation strip + identity/notes/tabs card.
 */
export function PersonPageSkeleton() {
  return (
    <PageWrapper>
      <PageHeaderSkeleton hasMenu />

      <Stack gap="xl">
        <Skeleton height={72} radius="md" width="100%" />

        <Paper p={{ base: "md", sm: "xl" }} radius="md" shadow="sm" withBorder>
          <Stack gap="lg">
            <Flex align="center" direction={{ base: "column", sm: "row" }} gap="md">
              <Skeleton
                circle
                h={{ base: "6rem", sm: "8rem" }}
                style={{ flexShrink: 0 }}
                w={{ base: "6rem", sm: "8rem" }}
              />
              <Stack align="center" flex={1} gap="xs" hiddenFrom="sm" w="100%">
                <Skeleton height={44} radius="sm" width="60%" />
                <Skeleton height={36} radius="md" width="100%" />
                <Skeleton height={36} radius="md" width="100%" />
                <Skeleton height={100} radius="md" width={212} />
              </Stack>
              <Stack flex={1} gap="xs" visibleFrom="sm">
                <Skeleton height={50} radius="md" width="100%" />
                <Skeleton height={36} radius="md" width="100%" />
                <Skeleton height={34} radius="md" width={330} />
              </Stack>
            </Flex>

            <Stack gap="xs">
              <Skeleton height={14} radius="sm" width={80} />
              <Skeleton height={120} radius="md" width="100%" />
            </Stack>

            <Group gap="sm">
              {["info", "social", "dates", "linkedin"].map((tab) => (
                <Skeleton height={32} key={tab} radius="sm" width={88} />
              ))}
            </Group>

            <Stack gap="sm">
              <Skeleton height={16} radius="sm" width="35%" />
              <Skeleton height={16} radius="sm" width="55%" />
              <Skeleton height={16} radius="sm" width="45%" />
            </Stack>
          </Stack>
        </Paper>
      </Stack>
    </PageWrapper>
  );
}
