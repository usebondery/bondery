import { parseBoundary, parseJson } from "@bondery/helpers/boundary";
import {
  API_KEY_BA_RESOURCE,
  API_KEY_PREFIX,
  type ApiKeyBaAction,
  type ApiKeyPermission,
} from "@bondery/schemas";
import { z } from "zod";

type BaApiKeyPermissions = Record<string, ApiKeyBaAction[]>;

/** The plugin stores permissions as JSON text, and gives an object for a key that it just made. */
const storedPermissionsSchema = z.object({ [API_KEY_BA_RESOURCE]: z.array(z.string()) });

/** An unreadable value gives no actions, so the key keeps only the read scope. */
function storedActions(permissions: unknown): string[] {
  try {
    const stored =
      typeof permissions === "string"
        ? parseJson(permissions, storedPermissionsSchema, "api key permissions")
        : parseBoundary(permissions, storedPermissionsSchema, "api key permissions");
    return stored[API_KEY_BA_RESOURCE];
  } catch {
    return [];
  }
}

export type { BaApiKeyPermissions };

/** Map product scope to Better Auth permissions JSON. */
export function baPermissionsFromProduct(permission: ApiKeyPermission): BaApiKeyPermissions {
  return permission === "full"
    ? { [API_KEY_BA_RESOURCE]: ["full"] }
    : { [API_KEY_BA_RESOURCE]: ["read"] };
}

/** Map stored Better Auth permissions back to product read/full scope. */
export function productPermissionFromBa(permissions: unknown): ApiKeyPermission {
  return storedActions(permissions).includes("full") ? "full" : "read";
}

/** Format stored `start` for list UI (e.g. `bondery_key_abc…`). */
export function formatApiKeyPrefixDisplay(start: string | null | undefined): string {
  if (start) {
    return `${start}…`;
  }

  return `${API_KEY_PREFIX}…`;
}
