"use client";

import {
  Group,
  Checkbox as MantineCheckbox,
  type CheckboxProps as MantineCheckboxProps,
  Tooltip,
  VisuallyHidden,
} from "@mantine/core";
import { IconHelpCircle } from "@tabler/icons-react";
import type { ReactElement, ReactNode } from "react";

export interface CheckboxProps extends MantineCheckboxProps {
  /**
   * Explanation of the label.
   *
   * A trailing help icon marks the hint. Hover the label or the icon to read it in a tooltip.
   * Screen readers get the same text as the input description.
   */
  hint?: ReactNode;
}

/**
 * Mantine `Checkbox` with an optional hint.
 *
 * The hint does not print as a second line, so the control stays one line tall and does not push
 * the rows below it. Use it instead of `description` when the explanation is only needed on demand.
 */
export function Checkbox({ hint, label, ...props }: CheckboxProps): ReactElement {
  if (hint === undefined) {
    return <MantineCheckbox label={label} {...props} />;
  }

  return (
    <MantineCheckbox
      {...props}
      description={<VisuallyHidden>{hint}</VisuallyHidden>}
      label={
        <Tooltip label={hint}>
          <Group component="span" gap={4} wrap="nowrap">
            <span>{label}</span>
            <IconHelpCircle
              aria-hidden
              size={14}
              stroke={1.8}
              style={{
                color: "var(--mantine-color-dimmed)",
                flexShrink: 0,
                pointerEvents: "none",
              }}
            />
          </Group>
        </Tooltip>
      }
    />
  );
}
