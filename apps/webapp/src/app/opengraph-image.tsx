import {
  createOgImageResponse,
  OG_DEFAULT_TAGLINE,
  OG_IMAGE_CONTENT_TYPE,
  OG_SIZE,
  OgMarketing,
} from "@bondery/branding/og";

export const alt = "Bondery: The open-source personal CRM for building better bonds";
export const contentType = OG_IMAGE_CONTENT_TYPE;
export const size = OG_SIZE;

export default function Image() {
  return createOgImageResponse(<OgMarketing tagline={OG_DEFAULT_TAGLINE} />);
}
