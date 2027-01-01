import type { MantineSize } from "@mantine/core";

/** An input `size`: a Mantine size, or any string Mantine accepts for a custom size. */
type InputSize = MantineSize | (string & {});

/**
 * Mantine's `ActionIcon` size that matches an input's height. A button of this size is as tall
 * as the input beside it, so it is as easy to tap.
 */
function inputButtonSize(size: InputSize): string {
  return `input-${size}`;
}

/**
 * Width of the right section for `count` square buttons, as the input's own height times the
 * count. `--input-height` follows the input `size`, so the buttons stay square at every size. Where
 * CSS makes the input taller, such as for touch, set `--input-button-size` to that height.
 *
 * @returns Undefined for no buttons, so Mantine keeps its default section width.
 */
function buttonSectionWidth(count: number): string | undefined {
  return count > 0 ? `calc(var(--input-button-size, var(--input-height)) * ${count})` : undefined;
}

export { buttonSectionWidth, type InputSize, inputButtonSize };
