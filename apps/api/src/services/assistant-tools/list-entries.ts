/**
 * The lists of a contact (phones, emails, addresses) as an assistant tool sends them.
 *
 * The REST API needs an id for every entry. A model often does not repeat the ids, so a tool call
 * may leave them out. An entry without an id that equals a stored one keeps the stored row. Any
 * other entry is new.
 */
import { generateId } from "@bondery/helpers/ids";
import {
  type ContactWritableFields,
  contactAddressReadSchema,
  contactListEntryIdSchema,
  emailEntryEntitySchema,
  phoneEntryEntitySchema,
} from "@bondery/schemas";
import { z } from "zod";
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { attachContactAddresses } from "../../lib/contacts/addresses.js";
import { attachContactChannels } from "../../lib/contacts/channels.js";
import {
  addressEntryKey,
  emailEntryKey,
  matchStoredEntries,
  phoneEntryKey,
} from "../../lib/contacts/match-stored-entries.js";

const draftIdSchema = contactListEntryIdSchema
  .optional()
  .describe("Identifier of a stored entry. Omit it for a new entry.");

/** Tool input for the lists of a contact. Spread it over the writable contact fields. */
const contactListDraftFields = {
  addresses: z
    .array(contactAddressReadSchema.extend({ id: draftIdSchema }))
    .nullable()
    .optional()
    .describe("Postal addresses. Replaces the full set when present."),
  emails: z
    .array(emailEntryEntitySchema.extend({ id: draftIdSchema }))
    .nullable()
    .optional()
    .describe("Email addresses. Replaces the full set when present."),
  phones: z
    .array(phoneEntryEntitySchema.extend({ id: draftIdSchema }))
    .nullable()
    .optional()
    .describe("Phone numbers. Replaces the full set when present."),
};

const contactListDraftsSchema = z.object(contactListDraftFields);

type ContactListDrafts = z.infer<typeof contactListDraftsSchema>;

/** Gives every draft an id: its own, the one of the equal stored row, or a new one. */
function withEntryIds<Draft extends { id?: string | undefined }, Stored extends { id: string }>(
  drafts: readonly Draft[],
  stored: readonly Stored[],
  keyOf: (entry: Draft | Stored) => string,
): (Omit<Draft, "id"> & { id: string })[] {
  const sentIds = new Set(drafts.map((draft) => draft.id));
  const free = stored.filter((row) => !sentIds.has(row.id));
  const matched = matchStoredEntries(
    drafts.filter((draft) => draft.id === undefined),
    free,
    { entry: keyOf, stored: keyOf },
  );
  const idOf = new Map(matched.map(({ entry, stored: row }) => [entry, row?.id]));
  return drafts.map((draft) => ({ ...draft, id: draft.id ?? idOf.get(draft) ?? generateId() }));
}

/** Completes the lists of a tool call. `personId` is null for a contact that does not exist yet. */
async function resolveContactLists(
  ctx: DomainContext,
  personId: string | null,
  { addresses, emails, phones }: ContactListDrafts,
): Promise<Pick<ContactWritableFields, "addresses" | "emails" | "phones">> {
  const person = personId === null ? [] : [{ hasAvatar: false, id: personId }];
  const db = domainDb(ctx);
  const [channels] = phones || emails ? await attachContactChannels(db, ctx.user.id, person) : [];
  const [places] = addresses ? await attachContactAddresses(db, ctx.user.id, person) : [];

  const lists: Pick<ContactWritableFields, "addresses" | "emails" | "phones"> = {};
  if (addresses !== undefined) {
    lists.addresses =
      addresses && withEntryIds(addresses, places?.addresses ?? [], addressEntryKey);
  }
  if (emails !== undefined) {
    lists.emails = emails && withEntryIds(emails, channels?.emails ?? [], emailEntryKey);
  }
  if (phones !== undefined) {
    lists.phones = phones && withEntryIds(phones, channels?.phones ?? [], phoneEntryKey);
  }
  return lists;
}

export { contactListDraftFields, resolveContactLists, withEntryIds };
