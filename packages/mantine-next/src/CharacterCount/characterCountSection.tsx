import { type InputProps, Text } from "@mantine/core";

/** Widest digit at text size `xs`, in px. */
const DIGIT_WIDTH = 8;
/** End inset of the count plus the space between the count and the value, in px. */
const SECTION_INSET = 20;

type CharacterCountSection = Pick<
  InputProps,
  "rightSection" | "rightSectionProps" | "rightSectionWidth"
>;

/**
 * Input props that show "12/200" at the end of a field. Spread them on any Mantine input.
 * The count keeps the same inset from the edge as the value has at the start.
 */
export function characterCountSection(length: number, maxLength: number): CharacterCountSection {
  const longestText = `${maxLength}/${maxLength}`;

  return {
    rightSection: (
      <Text c="dimmed" size="xs" style={{ fontVariantNumeric: "tabular-nums" }}>
        {length}/{maxLength}
      </Text>
    ),
    rightSectionProps: {
      style: { justifyContent: "flex-end", paddingInlineEnd: "var(--input-padding)" },
    },
    // The full width from the start, so the value does not move while the count grows.
    rightSectionWidth: longestText.length * DIGIT_WIDTH + SECTION_INSET,
  };
}
