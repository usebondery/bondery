import { OG_IMAGE_CONTENT_TYPE, OG_SIZE } from "@bondery/branding/og";
import { createLegalOgImage, LEGAL_OG_TITLES } from "@/lib/og/legal";

export const alt = LEGAL_OG_TITLES.security;
export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = OG_SIZE;

export default function Image() {
  return createLegalOgImage("security");
}
