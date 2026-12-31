import { DEFAULT_THEME } from "@mantine/core";

/** Colors that the group forms offer. */
const COLOR_SWATCHES = [
  ...DEFAULT_THEME.colors.red.slice(5, 8),
  ...DEFAULT_THEME.colors.pink.slice(5, 8),
  ...DEFAULT_THEME.colors.grape.slice(5, 8),
  ...DEFAULT_THEME.colors.violet.slice(5, 8),
  ...DEFAULT_THEME.colors.indigo.slice(5, 8),
  ...DEFAULT_THEME.colors.blue.slice(5, 8),
  ...DEFAULT_THEME.colors.cyan.slice(5, 8),
  ...DEFAULT_THEME.colors.teal.slice(5, 8),
  ...DEFAULT_THEME.colors.green.slice(5, 8),
  ...DEFAULT_THEME.colors.lime.slice(5, 8),
  ...DEFAULT_THEME.colors.yellow.slice(5, 8),
  ...DEFAULT_THEME.colors.orange.slice(5, 8),
];

/** A color for a group that has none yet. */
function getRandomColor(): string {
  return (
    COLOR_SWATCHES[Math.floor(Math.random() * COLOR_SWATCHES.length)] ??
    DEFAULT_THEME.colors.blue[6]
  );
}

export { COLOR_SWATCHES, getRandomColor };
