import { Box, Skeleton, Stack } from "@mantine/core";
import { PeopleTableSkeleton } from "@/app/(app)/app/(shell)/people/components/chrome/peopleSkeletons";
import { PageHeaderSkeleton } from "@/components/shell/PageHeaderSkeleton";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { MAP_CORNER_RADIUS_PX, MAP_HEIGHT_PX } from "../utils/mapConstants";
import classes from "./MapCanvas.module.css";

const styles = {
  canvas: classes["canvas"] ?? "",
  skeleton: classes["skeleton"] ?? "",
};

/**
 * Full-page skeleton for the Map page.
 * Mirrors: PageHeader, the map, then the people table.
 */
export function MapPageSkeleton() {
  return (
    <PageWrapper>
      <Stack gap="xl">
        <PageHeaderSkeleton />
        <Box className={styles.canvas}>
          <Skeleton
            className={styles.skeleton}
            height={MAP_HEIGHT_PX}
            radius={MAP_CORNER_RADIUS_PX}
          />
        </Box>
        <PeopleTableSkeleton columns={["name", "location", "headline"]} />
      </Stack>
    </PageWrapper>
  );
}
