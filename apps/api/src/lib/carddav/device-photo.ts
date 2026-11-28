import { createHash } from "node:crypto";
import { prisma } from "@bondery/db";
import type { DeviceCardPhoto } from "@bondery/vcard";
import { DomainError } from "../../domains/_shared/context.js";
import {
  deleteContactAvatarFile,
  getContactAvatarStoragePath,
  setContactHasAvatarSynced,
  storeNormalizedAvatarFile,
} from "../contacts/avatar-storage.js";
import { AVATAR_UPLOAD, validateImageMagicBytes } from "../platform/config.js";
import { AVATARS_BUCKET, getStorage } from "../storage/get-storage.js";
import { AVATAR_IMAGE_MAX_EDGE, normalizeImageToJpeg } from "../storage/normalize-image.js";
import { withSyncedWrite } from "../sync/synced-write.js";

/**
 * Why a device photo was refused. `unsupported_type` maps to 415 and `too_large` to 413.
 */
type DevicePhotoErrorReason = "too_large" | "unsupported_type";

class DevicePhotoError extends Error {
  readonly reason: DevicePhotoErrorReason;
  readonly status: 413 | 415;

  constructor(reason: DevicePhotoErrorReason, cause?: unknown) {
    super(
      reason === "too_large"
        ? `Photo is larger than ${AVATAR_UPLOAD.maxFileSizeMB} MB`
        : "Photo is not a supported image",
      cause === undefined ? undefined : { cause },
    );
    this.name = "DevicePhotoError";
    this.reason = reason;
    this.status = reason === "too_large" ? 413 : 415;
  }
}

interface DevicePhotoOptions {
  /** Device id. It goes to the sync log as `carddav:{deviceId}`. */
  deviceId?: string;
}

/**
 * Checks the size and the leading bytes of a device photo. The declared media type is never
 * read: a device can label any bytes `image/jpeg`. Cheap and free of I/O, so a route can run it
 * inside the card transaction and answer 413 or 415 before it writes anything.
 *
 * @throws DevicePhotoError `too_large` or `unsupported_type`.
 */
function validateDevicePhoto(photo: DeviceCardPhoto): Buffer {
  if (photo.bytes.byteLength > AVATAR_UPLOAD.maxFileSize) {
    throw new DevicePhotoError("too_large");
  }
  const bytes = Buffer.from(photo.bytes.buffer, photo.bytes.byteOffset, photo.bytes.byteLength);
  if (!validateImageMagicBytes(bytes)) {
    throw new DevicePhotoError("unsupported_type");
  }
  return bytes;
}

async function assertPersonOwned(
  userId: string,
  personId: string,
): Promise<{ hasAvatar: boolean }> {
  const person = await prisma.people.findFirst({
    select: { hasAvatar: true },
    where: { id: personId, userId },
  });
  if (!person) {
    throw new DomainError("Contact not found", 404, "contact_not_found");
  }
  return { hasAvatar: person.hasAvatar };
}

function syncContext(userId: string, options: DevicePhotoOptions) {
  return {
    user: { id: userId },
    ...(options.deviceId ? { wakeMeta: { sourceDeviceId: `carddav:${options.deviceId}` } } : {}),
  };
}

/**
 * Turns a device photo into the standard Bondery avatar: the same normalizer (EXIF rotation,
 * JPEG, longest edge 512 px), the same storage path and the same `withSyncedWrite` flag update
 * as a web upload. The device bytes are never stored.
 *
 * Storage I/O is not transactional, so this function cannot run inside a caller's database
 * transaction and must not: it would hold the address-book lock during network I/O. Call it
 * after the card transaction commits. It opens its own transaction for the flag update. Use
 * `validateDevicePhoto` inside the card transaction to refuse a bad photo before any write.
 *
 * @returns The new `avatar_updated_at`, the photo version in the card projection.
 * @throws DevicePhotoError For too large, not an image, or an image sharp cannot decode.
 * @throws DomainError `contact_not_found` when the person is not the user's.
 */
async function storeDevicePhoto(
  userId: string,
  personId: string,
  photo: DeviceCardPhoto,
  options: DevicePhotoOptions = {},
): Promise<{ avatarUpdatedAt: Date }> {
  const bytes = validateDevicePhoto(photo);
  await assertPersonOwned(userId, personId);

  let normalized: Buffer;
  try {
    normalized = await normalizeImageToJpeg(bytes, { maxEdge: AVATAR_IMAGE_MAX_EDGE });
  } catch (error) {
    throw new DevicePhotoError("unsupported_type", error);
  }
  await storeNormalizedAvatarFile(userId, personId, normalized);

  return withSyncedWrite(syncContext(userId, options), async (sw) => {
    await setContactHasAvatarSynced(sw, personId, true);
    const person = await sw.db.people.findFirstOrThrow({
      select: { avatarUpdatedAt: true },
      where: { id: personId, userId },
    });
    if (!person.avatarUpdatedAt) {
      throw new Error(`Person ${personId} has no avatar_updated_at after a photo write`);
    }
    return { avatarUpdatedAt: person.avatarUpdatedAt };
  });
}

/**
 * Clears the avatar the way a web delete does: removes the file, then sets `has_avatar` false in
 * a `withSyncedWrite`. Does nothing when the person has no avatar, so a device that repeats a
 * photo-less card adds no change to the sync log. Same transaction rule as `storeDevicePhoto`.
 *
 * @throws DomainError `contact_not_found` when the person is not the user's.
 */
async function removeDevicePhoto(
  userId: string,
  personId: string,
  options: DevicePhotoOptions = {},
): Promise<void> {
  const { hasAvatar } = await assertPersonOwned(userId, personId);
  if (!hasAvatar) {
    return;
  }
  await deleteContactAvatarFile(userId, personId);
  await withSyncedWrite(syncContext(userId, options), (sw) =>
    setContactHasAvatarSynced(sw, personId, false),
  );
}

/**
 * True when the device photo is byte-identical to the stored avatar. A device often sends back
 * the photo it received, and the server serves the stored JPEG as is, so a hash match means
 * "unchanged" and the avatar must stay. This costs one storage read.
 */
async function devicePhotoMatchesStored(
  userId: string,
  personId: string,
  photo: DeviceCardPhoto,
): Promise<boolean> {
  const stored = await getStorage().get(
    AVATARS_BUCKET,
    getContactAvatarStoragePath(userId, personId),
  );
  if (!stored) {
    return false;
  }
  const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
  return digest(stored) === digest(photo.bytes);
}

export type { DevicePhotoErrorReason, DevicePhotoOptions };
export {
  DevicePhotoError,
  devicePhotoMatchesStored,
  removeDevicePhoto,
  storeDevicePhoto,
  validateDevicePhoto,
};
