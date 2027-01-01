import "server-only";

import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { CarddavSettings } from "@bondery/schemas";
import { carddavSettingsResponseSchema } from "@bondery/schemas";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const DEFAULT_OPTIONS: ServerApiFetchOptions = {
  cache: "no-store",
};

/** CardDAV address and devices. `enabled` is false when the server does not offer CardDAV. */
export async function getCarddavSettingsServer(
  options: ReadOptions = {},
): Promise<CarddavSettings> {
  const raw = await serverApiJson(API_ROUTES.ME_CARDDAV, carddavSettingsResponseSchema, undefined, {
    ...DEFAULT_OPTIONS,
    ...options,
  });
  return raw.carddav;
}
