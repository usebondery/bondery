import type { ImportTypeResult } from "@bondery/schemas";
import {
  setContactHasAvatarSynced,
  uploadContactAvatarFile,
} from "../../lib/contacts/avatar-storage.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import type { DomainContext } from "../_shared/context.js";
import { typeResult } from "./import-helpers.js";

const PHOTO_UPLOAD_CONCURRENCY = 8;

type InsertedPerson = { hasAvatar: boolean; id: string };

/**
 * After the import commit, upload photos in chunks of eight, then set `has_avatar`
 * for that chunk in one short transaction. A failed photo is counted as skipped.
 */
export async function attachImportedPhotos(options: {
  ctx: DomainContext;
  insertedPeople: InsertedPerson[];
  insertedPersonIds: Set<string>;
  photos: Map<string, Buffer>;
  photosSkipped: number;
  remapPersonId: (sourceId: string) => string;
}): Promise<ImportTypeResult> {
  const { ctx, insertedPeople, insertedPersonIds, photos, photosSkipped, remapPersonId } = options;
  const userId = ctx.user.id;

  const insertedById = new Map(insertedPeople.map((person) => [person.id, person]));
  const photoEntries = [...photos.entries()];
  let storedCount = 0;

  for (let index = 0; index < photoEntries.length; index += PHOTO_UPLOAD_CONCURRENCY) {
    const chunk = photoEntries.slice(index, index + PHOTO_UPLOAD_CONCURRENCY);
    const storedIds: string[] = [];

    await Promise.all(
      chunk.map(async ([sourceId, buffer]) => {
        const remappedId = remapPersonId(sourceId);
        if (remappedId === userId || !insertedPersonIds.has(remappedId)) {
          return;
        }
        try {
          await uploadContactAvatarFile(userId, remappedId, buffer, "image/jpeg");
          storedIds.push(remappedId);
          const person = insertedById.get(remappedId);
          if (person) {
            person.hasAvatar = true;
          }
        } catch (error) {
          ctx.log?.warn({ err: error, personId: remappedId }, "Skipped an imported photo");
        }
      }),
    );

    if (storedIds.length === 0) {
      continue;
    }

    await withSyncedWrite(ctx, async (sw) => {
      for (const contactId of storedIds) {
        await setContactHasAvatarSynced(sw, contactId, true);
      }
    });
    storedCount += storedIds.length;
  }

  return typeResult(photos.size, storedCount, photosSkipped);
}
