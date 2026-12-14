/** Standard Open Graph / Twitter large-image canvas size. */
export const OG_SIZE = {
  height: 630,
  width: 1200,
} as const;

/** Brand gradient stops (matches logotype icon fill). */
export const OG_GRADIENT_FROM = "#7C3AED";
export const OG_GRADIENT_TO = "#C026D3";

/** Shared light brand wash used by all OG layouts. */
export const OG_BACKGROUND = "linear-gradient(135deg, #ffffff 0%, #faf5ff 55%, #fce7f3 100%)";

export const OG_SITE_NAME = "Bondery";

/** Default tagline on marketing OG cards (website + webapp root). */
export const OG_DEFAULT_TAGLINE = "The open-source personal CRM for building better bonds";

/**
 * Font families of the OG renderer, in fallback order. Lexend is the website body font. It has no
 * Cyrillic and no Greek, so Onest and a Greek Noto Sans take those glyphs. `fonts.ts` binds each
 * name to a bundled file.
 */
export const OG_FONT_FAMILIES = ["Lexend", "Onest", "Noto Sans"] as const;

/** CSS `font-family` value for every OG card: the families above as a quoted fallback list. */
export const OG_FONT_STACK: string = OG_FONT_FAMILIES.map((family) => `"${family}"`).join(", ");
