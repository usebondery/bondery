import { API_ROUTES } from "@bondery/helpers";
import { readJson } from "@bondery/helpers/boundary";
import { z } from "zod";
import { config } from "../../../config";
import { authenticatedFetch } from "../transport";

/** Only the fields that the popup shows. */
const userSettingsSchema = z.object({
  data: z.object({
    avatarUrl: z.string().nullish(),
    email: z.string().nullish(),
    id: z.string().nullish(),
    name: z.string().nullish(),
  }),
});

export interface UserSettingsProfile {
  avatarUrl: string | null;
  email: string | null;
  id?: string;
  name: string | null;
}

export async function fetchUserSettings(): Promise<UserSettingsProfile> {
  const response = await authenticatedFetch(`${config.apiUrl}${API_ROUTES.ME_SETTINGS}`, {
    method: "GET",
  });

  if (!response.ok) {
    throw new Error(`API error ${response.status}`);
  }

  const { data: settings } = await readJson(response, userSettingsSchema, "GET settings");

  return {
    avatarUrl: settings.avatarUrl ?? null,
    email: settings.email ?? null,
    id: settings.id ?? undefined,
    name: settings.name ?? null,
  };
}
