import {
  extractApiErrorFields,
  type SessionEndReason,
  sessionEndReasonFromCode,
} from "@bondery/helpers/api";

/**
 * Why a raw response says that this app's own session ended, or null when it does not say so.
 *
 * The status is not the whole answer. An upstream provider can make the API answer 401, and
 * signing the user out over that is wrong: they are still signed in, the request failed. So the
 * body has to name a session error code before the app ends the session.
 *
 * Reads a clone, so the caller still owns the body.
 */
export async function sessionEndReasonFromResponse(
  response: Response,
): Promise<SessionEndReason | null> {
  if (response.status !== 401) {
    return null;
  }

  try {
    return sessionEndReasonFromCode(extractApiErrorFields(await response.clone().text()).code);
  } catch {
    // An unreadable body names no code, so it reports no ended session.
    return null;
  }
}
