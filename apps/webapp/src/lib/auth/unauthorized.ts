import { extractApiErrorFields, isSessionExpiredErrorCode } from "@bondery/helpers/api";

export { isSessionExpiredApiError, isUnauthorizedApiError } from "@bondery/helpers/api";

/**
 * True when a raw response reports that this app's own session ended.
 *
 * The status is not the whole answer. An upstream provider can make the API answer 401, and
 * signing the user out over that is wrong: they are still signed in, the request failed. So the
 * body has to name a session error code before the app ends the session.
 *
 * Reads a clone, so the caller still owns the body.
 */
export async function isSessionExpiredResponse(response: Response): Promise<boolean> {
  if (response.status !== 401) {
    return false;
  }

  try {
    const { code } = extractApiErrorFields(await response.clone().text());
    return isSessionExpiredErrorCode(code);
  } catch {
    // An unreadable body names no code, so it reports no ended session.
    return false;
  }
}
