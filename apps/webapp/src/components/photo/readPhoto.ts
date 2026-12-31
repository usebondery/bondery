import { loadImage } from "@bondery/mantine-next";
import { AVATAR_UPLOAD } from "@/lib/platform/config";

const PHOTO_TYPES = new Set<string>(AVATAR_UPLOAD.allowedMimeTypes);

/**
 * Object URL of a photo file, or `null` when the browser cannot show it. The caller revokes it.
 * The size of the file has no limit, because only the crop is uploaded.
 */
export async function readPhotoFile(file: File): Promise<string | null> {
  if (!PHOTO_TYPES.has(file.type)) {
    return null;
  }
  const url = URL.createObjectURL(file);
  try {
    await loadImage(url);
    return url;
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

/**
 * URL of a saved photo that a canvas can read. The avatar on the page loads without CORS, so its
 * cached copy cannot be used. The extra parameter makes the browser ask again.
 */
export function savedPhotoCropUrl(avatarUrl: string): string {
  const url = new URL(avatarUrl, window.location.origin);
  url.searchParams.set("crop", "1");
  return url.href;
}
