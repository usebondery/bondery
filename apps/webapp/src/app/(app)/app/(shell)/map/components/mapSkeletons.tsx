import { Box, Skeleton, Stack } from "@mantine/core";
import { PeopleTableSkeleton } from "@/app/(app)/app/(shell)/people/components/chrome/peopleSkeletons";
import { PageHeaderSkeleton } from "@/components/shell/PageHeaderSkeleton";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { MAP_HEIGHT_PX } from "../utils/mapConstants";
import classes from "./MapCanvas.module.css";

const styles = {
  canvas: classes["canvas"] ?? "",
};

/**
 * Full-page skeleton for the Map page.
 * Mirrors: PageHeader, the edge-to-edge map, then the people table.
 */
export function MapPageSkeleton() {
  return (
    <PageWrapper>
      <Stack gap="xl">
        <PageHeaderSkeleton />
        <Box className={styles.canvas}>
          <Skeleton height={MAP_HEIGHT_PX} radius={0} />
        </Box>
        <PeopleTableSkeleton columns={["name", "location", "headline"]} />
      </Stack>
    </PageWrapper>
  );
}
