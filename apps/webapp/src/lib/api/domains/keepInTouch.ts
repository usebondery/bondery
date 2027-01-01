import { contactsListResponseSchema, keepInTouchCountResponseSchema } from "@bondery/schemas";
import { clientApiJson } from "@/lib/api/client";
import {
  buildKeepInTouchPath,
  KEEP_IN_TOUCH_COUNT_PATH,
  type KeepInTouchResult,
  parseKeepInTouchContacts,
  parseKeepInTouchCount,
} from "@/lib/api/resources/keepInTouch";

export type { KeepInTouchResult } from "@/lib/api/resources/keepInTouch";

export async function getKeepInTouchContacts(): Promise<KeepInTouchResult> {
  const raw = await clientApiJson(buildKeepInTouchPath(), contactsListResponseSchema);
  return parseKeepInTouchContacts(raw);
}

export async function getKeepInTouchOverdueCount(): Promise<number> {
  const raw = await clientApiJson(KEEP_IN_TOUCH_COUNT_PATH, keepInTouchCountResponseSchema);
  return parseKeepInTouchCount(raw);
}
