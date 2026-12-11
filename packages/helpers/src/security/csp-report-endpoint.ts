import { isFeatureSwitchedOn } from "#features/resolve.js";
import { API_ROUTES } from "#globals/paths.js";

/**
 * Env keys that control the CSP report URL. A type and not an interface, so any env-shaped
 * object reaches the registry, which reads an index-signature source.
 */
export type CspReportEnv = {
  BONDERY_PUBLIC_API_URL?: string;
  BONDERY_PUBLIC_CSP_REPORT_ENABLED?: string;
};

/**
 * Resolves the CSP violation report endpoint from the public API URL.
 *
 * The report URL is not configuration of its own. It is always
 * `${BONDERY_PUBLIC_API_URL}${API_ROUTES.SECURITY_CSP_REPORT}`, so deriving it
 * removes a second variable that could disagree with the API the reports are
 * posted to. That class of drift is what put a `.test` host into the production
 * examples once.
 *
 * Reporting is on by default. A self-host install sets
 * `BONDERY_PUBLIC_CSP_REPORT_ENABLED=false` to send nothing.
 *
 * @param env - Process environment. Any object with the two keys works.
 * @returns Absolute report URL, or `undefined` when reporting is disabled or
 * the API URL is missing.
 */
export function resolveCspReportEndpoint(env: CspReportEnv = {}): string | undefined {
  if (!isCspReportEnabled(env)) {
    return undefined;
  }

  const apiUrl = env.BONDERY_PUBLIC_API_URL?.trim();
  if (!apiUrl) {
    return undefined;
  }

  let origin: string;
  try {
    // `new URL` rejects a bare host and drops any trailing slash, so the
    // endpoint is absolute and joins without a double slash.
    ({ origin } = new URL(apiUrl));
  } catch {
    return undefined;
  }

  return `${origin}${API_ROUTES.SECURITY_CSP_REPORT}`;
}

/**
 * Whether the `csp-reports` feature is on. The registry decides: the switch is on until the
 * operator sets it to `"false"`, and every other value, including unset, keeps reporting on, so
 * a missing variable cannot silently disable collection.
 */
export function isCspReportEnabled(env: CspReportEnv = {}): boolean {
  return isFeatureSwitchedOn("csp-reports", env);
}
