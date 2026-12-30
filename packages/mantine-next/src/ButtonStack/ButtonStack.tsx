import { Box, type BoxProps } from "@mantine/core";
import { cn } from "cn";
import type { HTMLAttributes, ReactElement } from "react";

export type ButtonStackProps = BoxProps &
  Omit<HTMLAttributes<HTMLDivElement>, keyof BoxProps> & {
    /**
     * `start` is for a list that people scan. `center` keeps the group in the middle, for a
     * decision. In both, icons share one line and labels share one line.
     */
    align?: "start" | "center";
  };

/** Full-width `StackButton`s below each other. */
export function ButtonStack({
  align = "start",
  children,
  className,
  ...props
}: ButtonStackProps): ReactElement {
  return (
    <Box {...props} className={cn("buttonStack", className)} data-align={align}>
      {children}
    </Box>
  );
}
