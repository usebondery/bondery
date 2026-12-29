import type { ImportTypeResult } from "@bondery/schemas";
import {
  setContactHasAvatarSynced,
  uploadContactAvatarFile,
} from "../../lib/contacts/avatar-storage.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import type { DomainContext } from "../_shared/context.js";
import { typeResult } from "./import-helpers.js";

type InsertedPerson = { hasAvatar: boolean; id: string };

/**
 * After the import commit, upload each photo and set `has_avatar` in its own transaction.
 * A failed photo is counted as skipped and does not fail the import.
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
  let storedCount = 0;

  for (const [sourceId, buffer] of photos.entries()) {
    const remappedId = remapPersonId(sourceId);
    if (remappedId === userId || !insertedPersonIds.has(remappedId)) {
      continue;
    }
    try {
      await uploadContactAvatarFile(userId, remappedId, buffer, "image/jpeg");
      await withSyncedWrite(ctx, async (sw) => {
        await setContactHasAvatarSynced(sw, remappedId, true);
      });
      storedCount += 1;
      const person = insertedById.get(remappedId);
      if (person) {
        person.hasAvatar = true;
      }
    } catch {
      // A failed photo is skipped, as before, and does not fail the import.
    }
  }

  return typeResult(photos.size, storedCount, photosSkipped);
}
