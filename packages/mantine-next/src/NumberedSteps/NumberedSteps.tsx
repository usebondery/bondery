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
  /** Shown in the marker instead of the number. */
  indicator?: ReactNode;
  /** The number to show when there is no `indicator`. */
  number: number;
  /** Diameter in px. */
  size: number;
}

/** The round, light marker beside a step. It holds the number, or a custom indicator. */
function NumberedStepMarker({
  color,
  indicator,
  number,
  size,
}: NumberedStepMarkerProps): ReactElement {
  return (
    <ThemeIcon color={color} radius="xl" size={size} style={{ flexShrink: 0 }} variant="light">
      {indicator ?? (
        <Text component="span" fw={700} lh={1} size={markerFontSize(size)}>
          {number}
        </Text>
      )}
    </ThemeIcon>
  );
}

interface NumberedStep {
  /** The step body. A plain string renders as small body text. */
  content: ReactNode;
  /** Stable React key. */
  id: string;
  /**
   * Shown in the marker instead of a number, for a step that is not part of the sequence, such
   * as a question mark on a closing "More questions?" step. Pass an icon sized for the marker:
   * 16px for `sm`, 24px for `lg`.
   */
  indicator?: ReactNode;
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
 * For an optional last step such as "More questions? See our docs", add it to `steps` like any
 * other and give it an `indicator`, so it does not take a number.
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
              indicator={step.indicator}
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
