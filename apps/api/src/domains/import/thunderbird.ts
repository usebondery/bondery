import type { VCardImportCommitResponse, VCardPreparedContact } from "@bondery/schemas";
import type { DomainContext } from "../_shared/context.js";
import { commitVCardImport } from "./vcard.js";

/** Inserts Thunderbird CSV contacts through the shared vCard commit path. */
export function commitThunderbirdImport(
  ctx: DomainContext,
  contacts: VCardPreparedContact[],
): Promise<VCardImportCommitResponse> {
  return commitVCardImport(ctx, contacts, { groupKey: "thunderbird_import" });
}
