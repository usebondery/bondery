import { Box, Paper, Skeleton } from "@mantine/core";
import { PageHeaderSkeleton } from "@/components/shell/PageHeaderSkeleton";
import classes from "./KeepInTouchCard.module.css";

/** Skeleton for one card. It shares the grid of `KeepInTouchCard`, so nothing moves on load. */
function KeepInTouchCardSkeleton({ opacity = 1 }: { opacity?: number }) {
  return (
    <Paper className={classes["card"]} p="sm" radius="md" style={{ opacity }} withBorder>
      <div className={classes["person"]}>
        <Skeleton height={32} radius="xl" width={150} />
      </div>
      <Skeleton className={classes["due"]} height={14} radius="sm" width={90} />
      <Skeleton className={classes["met"]} height={12} radius="sm" width={120} />
      <div className={classes["actions"]}>
        <div className={classes["frequency"]}>
          <Skeleton height={30} radius="sm" visibleFrom="sm" />
          <Skeleton height={44} hiddenFrom="sm" radius="sm" />
        </div>
        <div>
          <Skeleton height={36} radius="sm" visibleFrom="sm" width={36} />
          <Skeleton height={44} hiddenFrom="sm" radius="sm" />
        </div>
      </div>
    </Paper>
  );
}

/**
 * Full-page skeleton for the Keep in Touch page.
 * Mirrors: PageHeader (date window picker as secondary) + contact list.
 */
export function KeepInTouchPageSkeleton() {
  return (
    <Box pb={{ base: "5.5rem", sm: "md" }} pt={{ base: 0, sm: "md" }} px={{ base: 0, sm: "md" }}>
      {/* Header: date window picker (~160px secondary, no primary action) */}
      <PageHeaderSkeleton controlsWidth={160} />

      <div
        className={classes["list"]}
        style={{
          maskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 100%)",
        }}
      >
        {Array.from({ length: 6 }, (_, slot) => slot).map((slot) => (
          <KeepInTouchCardSkeleton key={slot} opacity={[1, 1, 0.9, 0.75, 0.55, 0.35][slot] ?? 1} />
        ))}
      </div>
    </Box>
  );
}
