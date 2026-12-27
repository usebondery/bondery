import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BRAND_PRIMARY_COLOR, BRAND_STATUS_COLORS } from "@bondery/branding/colors";
import { DEFAULT_THEME } from "@mantine/core";
import { bonderyTheme } from "#theme.js";

describe("bonderyTheme", () => {
  it("pins branding-primary shade 5 to BRAND_PRIMARY_COLOR", () => {
    assert.equal(bonderyTheme.colors?.["branding-primary"]?.[5], BRAND_PRIMARY_COLOR);
  });

  it("draws toasts and buttons in the brand status colours", () => {
    const { blue, gray, green, red, yellow } = DEFAULT_THEME.colors;
    assert.deepEqual(BRAND_STATUS_COLORS, {
      danger: red[6],
      info: blue[6],
      neutral: gray[6],
      success: green[6],
      warning: yellow[6],
    });
  });
});
