import type { ReactElement } from "react";
import { ImageResponse } from "takumi-js/response";
import { OG_SIZE } from "#og/constants.js";
import { ogFonts } from "#og/fonts.js";

/** Content type of every OG image. WebP keeps a 1200x630 card well under the 5 MB X limit. */
export const OG_IMAGE_CONTENT_TYPE = "image/webp";

/**
 * Render an OG card element to a WebP `Response`, with the bundled fonts and the standard canvas.
 * Shared by the website and the webapp, so both draw the same card the same way.
 */
export async function createOgImageResponse(element: ReactElement): Promise<ImageResponse> {
  const fonts = await ogFonts();

  return new ImageResponse(element, {
    ...OG_SIZE,
    fonts,
    format: "webp",
  });
}
