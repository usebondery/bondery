/**
 * Best-effort import of OAuth provider avatar into storage for the myself contact.
 */

import { prisma } from "@bondery/db";
import { uploadContactAvatarAndSetFlag } from "../../lib/contacts/avatar-storage.js";
import { fetchImage } from "../../lib/outbound/fetch-image.js";
import { firstNonBlank } from "../../lib/platform/blank-text.js";
import logger from "../../lib/platform/logger.js";

type UserMetadata = {
  avatar_url?: string;
  picture?: string;
};

function getMetadataAvatarUrl(userMetadata: UserMetadata | undefined): string | null {
  return firstNonBlank(userMetadata?.avatar_url, userMetadata?.picture);
}

async function importMetadataAvatarToStorage(userId: string, avatarUrl: string): Promise<void> {
  try {
    const image = await fetchImage(avatarUrl, { purpose: "provider_avatar" });
    if (!image) {
      return;
    }
    await uploadContactAvatarAndSetFlag(
      { user: { id: userId } },
      userId,
      image.bytes,
      image.contentType,
    );
  } catch (error) {
    logger.warn({ err: error, userId }, "[me] Provider avatar import failed");
  }
}

/** Import provider avatar when myself contact has no stored avatar yet. */
export async function syncProviderAvatarIfNeeded(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    select: { image: true },
    where: { id: userId },
  });

  const metadataAvatarUrl = getMetadataAvatarUrl({ picture: user?.image ?? undefined });

  const myselfRow = await prisma.people.findFirst({
    select: { hasAvatar: true },
    where: { myself: true, userId },
  });

  const hasStoredAvatar = myselfRow?.hasAvatar ?? false;

  if (!hasStoredAvatar && metadataAvatarUrl) {
    await importMetadataAvatarToStorage(userId, metadataAvatarUrl);
  }
}
