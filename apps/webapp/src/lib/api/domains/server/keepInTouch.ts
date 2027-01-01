import "server-only";

import { contactsListResponseSchema } from "@bondery/schemas";
import {
  buildKeepInTouchPath,
  type KeepInTouchResult,
  parseKeepInTouchContacts,
} from "@/lib/api/resources/keepInTouch";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const CONTACTS_TAG = { next: { tags: ["contacts"] } } satisfies ServerApiFetchOptions;

export async function getKeepInTouchContactsServer(
  options: ReadOptions = {},
): Promise<KeepInTouchResult> {
  const raw = await serverApiJson(buildKeepInTouchPath(), contactsListResponseSchema, undefined, {
    ...CONTACTS_TAG,
    ...options,
  });
  return parseKeepInTouchContacts(raw);
}
