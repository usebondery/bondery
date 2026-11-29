/** The photo step of a device `PUT`, which runs after the card transaction commits. */
import { prisma } from "@bondery/db";
import type { DeviceCardPhoto } from "@bondery/vcard";
import logger from "../platform/logger.js";
import {
  DevicePhotoError,
  devicePhotoMatchesStored,
  removeDevicePhoto,
  storeDevicePhoto,
} from "./device-photo.js";
import type { DeviceWriteActor, PhotoPlan } from "./device-write-types.js";
import { decidePhoto } from "./merge.js";

/** Chooses what the device photo does to the avatar. */
async function decidePhotoAction(
  userId: string,
  plan: PhotoPlan,
  photo: DeviceCardPhoto | undefined,
) {
  if (plan.isNewPerson) {
    return photo ? "store" : "keep";
  }
  return decidePhoto({
    baseVersion: plan.baseVersion,
    currentVersion: plan.currentVersion,
    deviceHasPhoto: photo !== undefined,
    deviceMatchesStored: photo
      ? await devicePhotoMatchesStored(userId, plan.personId, photo)
      : false,
  });
}

/**
 * The work after the commit. A photo is storage I/O, so it cannot sit in the card transaction.
 * The decision reads the version the transaction saw: when Bondery changed the avatar in the
 * meantime, the device photo is stale and Bondery keeps its avatar.
 *
 * @returns True when the avatar changed.
 */
async function applyPhotoAfterCommit(
  device: DeviceWriteActor,
  plan: PhotoPlan,
  photo: DeviceCardPhoto | undefined,
): Promise<boolean> {
  const { userId } = device;
  const action = await decidePhotoAction(userId, plan, photo);
  if (action === "keep") {
    return false;
  }

  if (!plan.isNewPerson) {
    const person = await prisma.people.findFirst({
      select: { avatarUpdatedAt: true, hasAvatar: true },
      where: { id: plan.personId, userId },
    });
    const liveVersion = person?.hasAvatar ? (person.avatarUpdatedAt?.toISOString() ?? null) : null;
    if (liveVersion !== plan.currentVersion) {
      return false;
    }
  }

  const options = { deviceId: device.id };
  if (action === "remove") {
    await removeDevicePhoto(userId, plan.personId, options);
    return true;
  }
  if (!photo) {
    return false;
  }
  try {
    await storeDevicePhoto(userId, plan.personId, photo, options);
    return true;
  } catch (error) {
    if (error instanceof DevicePhotoError) {
      // The bytes passed the size and signature check but the image cannot be decoded.
      logger.warn(
        { deviceId: device.id, reason: error.reason },
        "carddav: a device photo could not be stored",
      );
      return false;
    }
    throw error;
  }
}

export { applyPhotoAfterCommit };
