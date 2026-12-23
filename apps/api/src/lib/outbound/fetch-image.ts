/** Download an image from an untrusted URL: a vCard photo, a social profile, a sign-in avatar. */
import { AVATAR_UPLOAD, validateImageMagicBytes } from "../platform/config.js";
import logger from "../platform/logger.js";
import { fetchUntrustedUrl, OutboundRequestError } from "./outbound-fetch.js";

const IMAGE_ACCEPT = "image/avif,image/webp,image/apng,image/*,*/*;q=0.8";

/**
 * Where the URL came from, with the hosts we expect there. A download from another public host
 * still works and writes a log line, so the list can be proven before anything enforces it.
 * A vCard can name any host, so it has no list.
 */
const EXPECTED_HOSTS = {
  provider_avatar: ["avatars.githubusercontent.com", "licdn.com"],
  social_image: ["licdn.com", "cdninstagram.com", "fbcdn.net"],
  vcard_photo: null,
} as const satisfies Record<string, readonly string[] | null>;

type ImagePurpose = keyof typeof EXPECTED_HOSTS;

function isExpectedHost(purpose: ImagePurpose, host: string): boolean {
  const expected = EXPECTED_HOSTS[purpose];
  return expected === null || expected.some((name) => host === name || host.endsWith(`.${name}`));
}

/** Largest number of image downloads one API request runs at the same time. */
export const IMAGE_FETCH_CONCURRENCY = 5;

export interface FetchedImage {
  bytes: Buffer;
  contentType: string;
}

/**
 * Fetch an image, or return null when the URL is refused, the request fails or the body is not an
 * image. The caller must not tell its client why: that would turn the API into a port scanner.
 * The log names the host only, because a path or query can hold personal data.
 */
export async function fetchImage(
  url: string,
  options: { purpose: ImagePurpose },
): Promise<FetchedImage | null> {
  const { purpose } = options;
  const host = URL.parse(url)?.hostname ?? "";
  try {
    const { bytes, contentType } = await fetchUntrustedUrl(url, {
      accept: IMAGE_ACCEPT,
      maxBytes: AVATAR_UPLOAD.maxFileSize,
    });
    const isImageType = contentType === "" || contentType.startsWith("image/");
    if (!isImageType || !validateImageMagicBytes(bytes)) {
      logger.warn({ host, purpose, reason: "not_an_image" }, "[outbound] Image refused");
      return null;
    }
    if (!isExpectedHost(purpose, host)) {
      logger.warn({ host, purpose }, "[outbound] Image from an unexpected host");
    }
    return { bytes, contentType };
  } catch (error) {
    const reason = error instanceof OutboundRequestError ? error.reason : "unknown";
    logger.warn({ host, purpose, reason }, "[outbound] Image refused");
    return null;
  }
}
