import { readJson, requestSource } from "@bondery/helpers/boundary";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { z } from "zod";
import { SMALL_REQUEST_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import { nonEmpty } from "../shared/nonEmpty";

/** The part of `GET /me/settings` that the consent page shows. */
const profileSchema = z.object({
  data: z.object({
    avatarUrl: z.string().nullable(),
    email: z.string(),
    name: z.string().nullable(),
  }),
});

type ConsentAccount = {
  avatarUrl: string | null;
  email: string;
  name: string | null;
};

type ConsentUser = {
  email: string;
  name?: string | null;
};

/**
 * The account that the consent page shows: the profile name and photo, as on the confirm page.
 *
 * It asks the API directly, not through the webapp's BFF. The consent uses the session of the
 * authorization server, and the webapp session is a separate one that can be absent or belong
 * to another account. Without a matching profile, the session user's own name stands in.
 */
async function resolveConsentAccount(
  apiBaseUrl: string,
  user: ConsentUser,
): Promise<ConsentAccount> {
  const fallback = { avatarUrl: null, email: user.email, name: nonEmpty(user.name) ?? null };

  try {
    const response = await fetchWithDeadline(
      `${apiBaseUrl}${API_ROUTES.ME_SETTINGS}`,
      { credentials: "include" },
      { timeoutMs: SMALL_REQUEST_TIMEOUT_MS },
    );
    if (!response.ok) {
      return fallback;
    }

    const { data } = await readJson(response, profileSchema, requestSource(API_ROUTES.ME_SETTINGS));
    if (data.email !== user.email) {
      return fallback;
    }

    return {
      avatarUrl: data.avatarUrl,
      email: user.email,
      name: nonEmpty(data.name) ?? fallback.name,
    };
  } catch {
    // The photo and the name are a help. Without them the email still names the account.
    return fallback;
  }
}

export { type ConsentAccount, resolveConsentAccount };
