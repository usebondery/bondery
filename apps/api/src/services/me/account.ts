import { prisma } from "@bondery/db";
import type { DomainContext } from "../../domains/_shared/context.js";
import { DomainError } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { deleteUserWithTeardown } from "../../lib/auth/teardown-user.js";
import {
  deleteContactAvatarAndClearFlag,
  uploadContactAvatarAndSetFlag,
} from "../../lib/contacts/avatar-storage.js";
import { validateImageMagicBytes, validateImageUpload } from "../../lib/platform/config.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { resolveContactAvatarUrl } from "../../lib/storage/avatar-urls.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import { captureProductEvent } from "../analytics/posthog-capture.js";

export async function updateAccountMetadata(
  ctx: DomainContext,
  input: { name?: string; middlename?: string; surname?: string },
) {
  const db = domainDb(ctx);
  const { user } = ctx;

  const myselfUpdates: {
    firstName?: string;
    lastName?: string;
    middleName?: string;
  } = {};
  if (input.name !== undefined) {
    myselfUpdates.firstName = input.name;
  }
  if (input.surname !== undefined) {
    myselfUpdates.lastName = input.surname;
  }
  if (input.middlename !== undefined) {
    myselfUpdates.middleName = input.middlename;
  }

  if (input.name !== undefined || Object.keys(myselfUpdates).length > 0) {
    try {
      await withSyncedWrite(ctx, async (sw) => {
        if (input.name !== undefined) {
          await sw.db.user.update({
            data: { name: input.name },
            where: { id: user.id },
          });
        }

        if (Object.keys(myselfUpdates).length > 0) {
          const updated = await sw.db.people.updateManyAndReturn({
            data: myselfUpdates,
            where: { myself: true, userId: user.id },
          });
          sw.touch(
            "people",
            updated.map((row) => row.id),
          );
        }
      });
    } catch (error) {
      throw internal("account_failed_to_update_account", error);
    }
  }

  const profile = await db.user.findUnique({
    select: { email: true, id: true, name: true },
    where: { id: user.id },
  });
  const myself = await db.people.findFirst({
    select: {
      avatarUpdatedAt: true,
      firstName: true,
      hasAvatar: true,
      lastName: true,
      middleName: true,
    },
    where: { myself: true, userId: user.id },
  });

  const avatarUrl = myself?.hasAvatar
    ? resolveContactAvatarUrl(user.id, {
        avatarUpdatedAt: myself.avatarUpdatedAt,
        hasAvatar: true,
        id: user.id,
      })
    : null;

  return {
    data: {
      email: profile?.email ?? user.email,
      id: user.id,
      user_metadata: {
        avatar_url: avatarUrl,
        middlename: myself?.middleName ?? undefined,
        name: myself?.firstName ?? profile?.name ?? undefined,
        surname: myself?.lastName ?? undefined,
      },
    },
    success: true as const,
  };
}

export async function deleteAccount(ctx: DomainContext): Promise<{ success: true }> {
  const { user, log } = ctx;

  try {
    const profile = await prisma.user.findUnique({
      select: { email: true, id: true, name: true },
      where: { id: user.id },
    });

    if (!profile) {
      throw internal("account_failed_to_delete_account");
    }

    await captureProductEvent(ctx, "account_settings:account_delete");

    await deleteUserWithTeardown(
      {
        email: profile.email,
        id: profile.id,
        name: profile.name,
      },
      log,
    );

    log?.info({ userId: user.id }, "Account deleted");
    return { success: true };
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw internal("account_failed_to_delete_account", error);
  }
}

export async function uploadProfilePhoto(
  ctx: DomainContext,
  buffer: Buffer,
  mimeType: string,
): Promise<{ success: true; data: { avatarUrl: string } }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  const validation = validateImageUpload({ size: buffer.length, type: mimeType });
  if (!validation.isValid) {
    throw new DomainError(validation.error ?? "Invalid upload", 400, "account_invalid");
  }

  if (!validateImageMagicBytes(buffer)) {
    throw new DomainError(
      "File content does not match a valid image format",
      400,
      "account_photo_invalid_format",
    );
  }

  try {
    await uploadContactAvatarAndSetFlag(ctx, user.id, buffer, mimeType);
  } catch (error) {
    throw internal("account_failed_to_upload_profile_photo", error);
  }

  const myself = await db.people.findFirst({
    select: { avatarUpdatedAt: true },
    where: { id: user.id, userId: user.id },
  });
  const avatarUrl = resolveContactAvatarUrl(user.id, {
    avatarUpdatedAt: myself?.avatarUpdatedAt,
    hasAvatar: true,
    id: user.id,
  });

  if (!avatarUrl) {
    throw internal("account_failed_to_generate_avatar_url");
  }

  return { data: { avatarUrl }, success: true };
}

export async function deleteProfilePhoto(ctx: DomainContext): Promise<{ success: true }> {
  const { user } = ctx;
  await deleteContactAvatarAndClearFlag(ctx, user.id);
  return { success: true };
}
