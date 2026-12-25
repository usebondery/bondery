/**
 * Bondery-owned paint tokens.
 *
 * Neutrals and status colours are pinned from installed `@mantine/core` 9.6.3 `DEFAULT_THEME` colors
 * and `defaultCssVariablesResolver`. This module must not import `@mantine/core`.
 */

export const BRAND_PRIMARY_SHADES = [
  "#faedff",
  "#edd9f7",
  "#d8b1ea",
  "#c186dd",
  "#ae62d2",
  "#a34bcb",
  "#9d3fc9",
  "#8931b2",
  "#7a2aa0",
  "#6b218d",
] as const;

export const BRAND_PRIMARY_COLOR: (typeof BRAND_PRIMARY_SHADES)[5] = BRAND_PRIMARY_SHADES[5];
export const BRAND_PRIMARY_HOVER: (typeof BRAND_PRIMARY_SHADES)[6] = BRAND_PRIMARY_SHADES[6];
export const BRAND_PRIMARY_PRESS: (typeof BRAND_PRIMARY_SHADES)[7] = BRAND_PRIMARY_SHADES[7];
export const BRAND_PRIMARY_TEXT = "#ffffff";

/**
 * Status colours: what a state means, the same in every app. They are Mantine's shade 6, so an
 * image or an icon matches a toast or a button with `color="red"`, `"yellow"`, `"green"`,
 * `"blue"` or `"gray"`.
 */
export const BRAND_STATUS_COLORS = {
  /** Failed, stopped or destructive. */
  danger: "#fa5252",
  /** In progress, or good to know. */
  info: "#228be6",
  /** Nothing to do: paused, waiting. */
  neutral: "#868e96",
  /** Done. */
  success: "#40c057",
  /** The user must act. Put dark content on it: white is not readable on yellow. */
  warning: "#fab005",
} as const;

/** Near-black for outlines and for content on `BRAND_STATUS_COLORS.warning`. */
export const BRAND_INK_COLOR = "#0b0b0d";

/**
 * Third-party brand colours.
 *
 * These are the owners' own colours, used only to name a real integration. Change a value
 * here when the owner publishes a new mark, not at the call site.
 */

/** Anthropic / Claude brand orange. */
export const ANTHROPIC_BRAND_COLOR = "#D97757";

/** GitHub brand black. */
export const GITHUB_BRAND_COLOR = "#181717";

/** Hover state for a GitHub-branded button: the brand black lifted slightly. */
export const GITHUB_BRAND_HOVER = "#2f2f2f";

/** Neutral dark tile that the white MCP and Hermes marks sit on. */
export const DARK_TILE_COLOR = "#16181D";

/** ChatGPT tile surface. The OpenAI mark is drawn in black on top of it. */
export const CHATGPT_TILE_COLOR = "#FFFFFF";

export interface BrandSurfaceColors {
  /** `--mantine-color-body` */
  body: string;
  /** `--mantine-color-default-border` */
  border: string;
  /** `--mantine-color-dimmed` */
  dimmed: string;
  /** `--mantine-color-default-hover` */
  hover: string;
  /** Mantine `gray.0` (light) / `dark.8` (dark) */
  mutedCanvas: string;
  /** `--mantine-color-default` */
  surface: string;
  /** `--mantine-color-text` */
  text: string;
}

export const BRAND_SURFACES: Record<"dark" | "light", BrandSurfaceColors> = {
  dark: {
    /** `--mantine-color-body` (`dark.7`) */
    body: "#242424",
    /** `--mantine-color-default-border` (`dark.4`) */
    border: "#424242",
    /** `--mantine-color-dimmed` (`dark.2`) */
    dimmed: "#828282",
    /** `--mantine-color-default-hover` (`dark.5`) */
    hover: "#3b3b3b",
    /** Mantine `dark.8` */
    mutedCanvas: "#1f1f1f",
    /** `--mantine-color-default` (`dark.6`) */
    surface: "#2e2e2e",
    /** `--mantine-color-text` (`dark.0`) */
    text: "#C9C9C9",
  },
  light: {
    /** `--mantine-color-body` (`theme.white`) */
    body: "#fff",
    /** `--mantine-color-default-border` (`gray.4`) */
    border: "#ced4da",
    /** `--mantine-color-dimmed` (`gray.6`) */
    dimmed: "#868e96",
    /** `--mantine-color-default-hover` (`gray.0`) */
    hover: "#f8f9fa",
    /** Mantine `gray.0` */
    mutedCanvas: "#f8f9fa",
    /** `--mantine-color-default` (`theme.white`) */
    surface: "#fff",
    /** `--mantine-color-text` (`theme.black`) */
    text: "#000",
  },
};
