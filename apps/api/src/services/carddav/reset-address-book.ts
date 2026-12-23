import { randomUUID } from "node:crypto";
import type { Prisma } from "@bondery/db";

/**
 * Clears what the synced address book holds once a user has no device left. Deletes the cards
 * (their versions cascade) and resets the kept address-book row with a new random `generation`,
 * so a token from an earlier connection can never match a new one. It also sets
 * `projection_version` to 0 and clears the rebuild cursor, so the next connection rebuilds every
 * card from the persons instead of reading a change log that may be pruned. Persons and
 * `people_vcard_extras` stay.
 *
 * The address-book row is locked first, so a reconcile in flight finishes before the cards go
 * and cannot write cards under the new generation from stale state.
 *
 * Call it inside the transaction that deletes the last device, after `lockUserDevices`.
 */
export async function resetAddressBook(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM carddav_address_books WHERE user_id = ${userId}::uuid FOR UPDATE`;

  await tx.carddavCard.deleteMany({ where: { userId } });
  await tx.carddavAddressBook.updateMany({
    data: {
      generation: randomUUID(),
      projectionVersion: 0,
      rebuildAfterPersonId: null,
      rebuildHead: null,
      reconciledThrough: 0,
      revision: 0,
      tombstoneFloor: 0,
    },
    where: { userId },
  });
}
