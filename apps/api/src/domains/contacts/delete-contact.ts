import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { deletePeople } from "./delete-contacts.js";

export async function deleteContact(
  ctx: DomainContext,
  personId: string,
): Promise<{ data: { deletedId: string }; txid: string; serverSequence: number }> {
  const contact = await domainDb(ctx).people.findFirst({
    select: { myself: true },
    where: { id: personId, userId: ctx.user.id },
  });

  if (contact?.myself) {
    throw new DomainError(
      "Cannot delete your own contact card",
      403,
      "contact_delete_self_forbidden",
    );
  }

  const { deletedIds, serverSequence, txid } = await deletePeople(ctx, [personId]);
  if (deletedIds.length === 0) {
    throw new DomainError("Contact not found", 404, "contact_not_found");
  }

  return { data: { deletedId: personId }, serverSequence, txid };
}
