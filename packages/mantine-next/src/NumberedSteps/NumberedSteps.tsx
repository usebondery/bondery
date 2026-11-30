import { Group, type MantineColor, Text, ThemeIcon } from "@mantine/core";
import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";
import { markerFontSize } from "#NumberedSteps/markerFontSize.js";

type NumberedStepsSize = "lg" | "sm";

/**
 * Marker diameter per size, in px. `numberedSteps.css` sets the same two values as
 * `--numbered-step-marker`, which it uses to place the connecting line. Change both together.
 */
const MARKER_SIZE_PX: Record<NumberedStepsSize, number> = { lg: 44, sm: 28 };

interface NumberedStepMarkerProps {
  /** Mantine color of the marker. Default: the theme's primary color. */
  color?: MantineColor;
  /** The number to show. */
  number: number;
  /** Diameter in px. */
  size: number;
}

/** The round, light number beside a step. */
function NumberedStepMarker({ color, number, size }: NumberedStepMarkerProps): ReactElement {
  return (
    <ThemeIcon color={color} radius="xl" size={size} style={{ flexShrink: 0 }} variant="light">
      <Text component="span" fw={700} lh={1} size={markerFontSize(size)}>
        {number}
      </Text>
    </ThemeIcon>
  );
}

interface NumberedStep {
  /** The step body. A plain string renders as small body text. */
  content: ReactNode;
  /** Stable React key. */
  id: string;
  /** Shown instead of the position, for a list that skips or restarts a number. */
  number?: number;
}

interface NumberedStepsProps {
  /** Class for each step body. The docs pass their prose rhythm class. */
  bodyClassName?: string;
  /** Mantine color of the markers. Default: the theme's primary color. */
  color?: MantineColor;
  /** `sm` for modals and cards. `lg` for the docs. Default `sm`. */
  size?: NumberedStepsSize;
  steps: NumberedStep[];
}

/**
 * An ordered list of steps with round numbered markers joined by a thin line. A step body can hold
 * text, a button, an input, a code block or a link. The docs, the import modals and the CardDAV
 * setup all use it, so every instruction list looks the same. `lg` is the docs size and `sm` is
 * the compact size for modals.
 *
 * For an optional last step such as "See the steps in our docs", add it to `steps` like any other.
 */
function NumberedSteps({
  bodyClassName,
  color,
  size = "sm",
  steps,
}: NumberedStepsProps): ReactElement {
  return (
    <ol className="numberedSteps" data-size={size}>
      {steps.map((step, index) => (
        <li className="numberedStep" key={step.id}>
          <Group align="flex-start" gap="sm" wrap="nowrap">
            <NumberedStepMarker
              color={color}
              number={step.number ?? index + 1}
              size={MARKER_SIZE_PX[size]}
            />
            <div className={cn("numberedStepBody", bodyClassName)}>
              {typeof step.content === "string" ? (
                <Text size="sm">{step.content}</Text>
              ) : (
                step.content
              )}
            </div>
          </Group>
        </li>
      ))}
    </ol>
  );
}

export { type NumberedStep, NumberedSteps, type NumberedStepsProps, type NumberedStepsSize };
