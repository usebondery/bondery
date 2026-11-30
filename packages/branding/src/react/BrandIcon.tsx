import type { CSSProperties, ReactElement } from "react";
import {
  BRAND_ICON_BACKGROUND,
  BRAND_ICON_KIND,
  BRAND_ICON_SRC,
  type BrandIconName,
} from "../brandIcons.generated.js";

export type { BrandIconName } from "../brandIcons.generated.js";

export interface BrandIconProps {
  /** Paint the glyph this colour. Defaults to white, which reads on every brand colour. */
  glyphColor?: string;
  /** Product whose mark to draw. */
  name: BrandIconName;
  /**
   * Corner radius of the mask tile. Defaults to 28% of `size`, which reads as a squircle.
   * Colour marks keep their own silhouette, so the radius never clips them.
   */
  radius?: number;
  /** Tile edge length in CSS px. Mask glyphs are inset to 60% of this. */
  size?: number;
  style?: CSSProperties;
}

/**
 * A brand logo on its own brand-coloured tile, or a full-colour mark with no tile.
 *
 * Mask marks are painted as a CSS mask, so they take `glyphColor` and stay a vector at any size.
 * Colour marks are drawn as a background image at `size`, unclipped: the artwork carries its own
 * silhouette, and a tile radius would cut off marks that fill the frame, such as the ProtonMail
 * envelope. Use it anywhere a real product needs to be recognisable: integration tiles, import
 * sources, connected accounts.
 */
export function BrandIcon({
  name,
  size = 32,
  radius,
  glyphColor = "#fff",
  style,
}: BrandIconProps): ReactElement {
  const cornerRadius = radius ?? Math.round(size * 0.28);

  if (BRAND_ICON_KIND[name] === "color") {
    return (
      <span
        aria-hidden="true"
        style={{
          backgroundImage: `url("${BRAND_ICON_SRC[name]}")`,
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          backgroundSize: "contain",
          display: "inline-block",
          flexShrink: 0,
          height: size,
          width: size,
          ...style,
        }}
      />
    );
  }

  const glyphSize = Math.round(size * 0.6);

  return (
    <span
      aria-hidden="true"
      style={{
        alignItems: "center",
        background: BRAND_ICON_BACKGROUND[name],
        borderRadius: cornerRadius,
        display: "inline-flex",
        flexShrink: 0,
        height: size,
        justifyContent: "center",
        width: size,
        ...style,
      }}
    >
      <span
        style={{
          backgroundColor: glyphColor,
          display: "block",
          height: glyphSize,
          maskImage: `url("${BRAND_ICON_SRC[name]}")`,
          maskPosition: "center",
          maskRepeat: "no-repeat",
          maskSize: "contain",
          WebkitMaskImage: `url("${BRAND_ICON_SRC[name]}")`,
          WebkitMaskPosition: "center",
          WebkitMaskRepeat: "no-repeat",
          WebkitMaskSize: "contain",
          width: glyphSize,
        }}
      />
    </span>
  );
}
