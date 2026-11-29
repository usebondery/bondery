import {
  Box,
  Group,
  type MantineColor,
  type MantineSpacing,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import type { ReactElement, ReactNode } from "react";
import { markerFontSize } from "#NumberedSteps/markerFontSize.js";

/** Marker diameter in px. The import modals, the CardDAV setup and the docs share it. */
const DEFAULT_MARKER_SIZE_PX = 22;

/** Pulls a one-line marker down to the first line of text beside it. */
const MARKER_TOP_OFFSET_PX = 1;

export interface NumberedStepMarkerProps {
  /** Mantine color of the marker. Default `blue`. */
  color?: MantineColor;
  /** The number to show. */
  number: number;
  /** Diameter in px. Default 22. */
  size?: number;
  /** `filled` is the default. The docs use `light`. */
  variant?: "filled" | "light";
}

/**
 * The round number beside a step. Use it alone when a layout has its own list markup, as the
 * docs steps do. Use `NumberedSteps` for a plain list of steps.
 */
export function NumberedStepMarker({
  color = "blue",
  number,
  size = DEFAULT_MARKER_SIZE_PX,
  variant = "filled",
}: NumberedStepMarkerProps): ReactElement {
  return (
    <ThemeIcon color={color} radius="xl" size={size} style={{ flexShrink: 0 }} variant={variant}>
      <Text component="span" fw={700} lh={1} size={markerFontSize(size)}>
        {number}
      </Text>
    </ThemeIcon>
  );
}

export interface NumberedStep {
  /** The step body. A plain string renders as small body text. */
  content: ReactNode;
  /** Stable React key. */
  id: string;
  /** Shown instead of the position, for a list that skips or restarts a number. */
  number?: number;
}

export interface NumberedStepsProps {
  /** Mantine color of the markers. Default `blue`. */
  color?: MantineColor;
  /** Space between steps. Default `sm`. */
  gap?: MantineSpacing;
  steps: NumberedStep[];
}

/**
 * An ordered list of steps, each with a numbered marker. A step body can hold text, a button,
 * an input or a code block. One component serves every instruction screen, so the markers look
 * the same everywhere.
 */
export function NumberedSteps({
  color = "blue",
  gap = "sm",
  steps,
}: NumberedStepsProps): ReactElement {
  return (
    <Stack className="numberedSteps" component="ol" gap={gap}>
      {steps.map((step, index) => (
        <li className="numberedStep" key={step.id}>
          <Group align="flex-start" gap="sm" wrap="nowrap">
            <Box mt={MARKER_TOP_OFFSET_PX}>
              <NumberedStepMarker color={color} number={step.number ?? index + 1} />
            </Box>
            <Box className="numberedStepBody">
              {typeof step.content === "string" ? (
                <Text size="sm">{step.content}</Text>
              ) : (
                step.content
              )}
            </Box>
          </Group>
        </li>
      ))}
    </Stack>
  );
}
