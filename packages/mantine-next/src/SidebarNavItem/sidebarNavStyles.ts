/**
 * Metrics shared by every sidebar row.
 *
 * The inline padding keeps the icon centred in the collapsed rail (`--sidebar-icon-pl` in
 * styles.css), so the icon does not move when the sidebar expands or collapses.
 */
export const ITEM_PADDING = {
  paddingBottom: "var(--mantine-spacing-xs)",
  paddingInlineEnd: "var(--sidebar-icon-pl)",
  paddingInlineStart: "var(--sidebar-icon-pl)",
  paddingTop: "var(--mantine-spacing-xs)",
} as const;

/** `UnstyledButton` and `Group` take no `radius` prop. Use this in `style.borderRadius`. */
export const NAV_LINK_ITEM_BORDER_RADIUS = "var(--mantine-radius-default)";

/** Active page wins over hover. */
export function sidebarRowBackground(
  active: boolean,
  hovered: boolean,
):
  | "var(--mantine-primary-color-filled)"
  | "var(--mantine-primary-color-light-hover)"
  | "transparent" {
  if (active) {
    return "var(--mantine-primary-color-filled)";
  }
  return hovered ? "var(--mantine-primary-color-light-hover)" : "transparent";
}
