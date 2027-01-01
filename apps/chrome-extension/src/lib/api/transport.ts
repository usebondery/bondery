import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { browser } from "wxt/browser";
import { clearTokens, getAccessToken } from "../auth";
import { AuthRequiredError } from "./auth-required-error";
import { ExtensionOutdatedError } from "./extension-outdated-error";

/** How long an API call may take when its caller passes no `timeoutMs`. */
const DEFAULT_TIMEOUT_MS = 30_000;

export { AuthRequiredError } from "./auth-required-error";
export { ExtensionOutdatedError } from "./extension-outdated-error";

export async function authenticatedFetch(
  url: string,
  options: RequestInit = {},
  { timeoutMs = DEFAULT_TIMEOUT_MS }: { timeoutMs?: number } = {},
): Promise<Response> {
  const token = await getAccessToken();

  if (!token) {
    throw new AuthRequiredError("Not authenticated");
  }

  const extensionVersion = browser.runtime.getManifest().version;

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
    Authorization: `Bearer ${token}`,
    "X-Bondery-Extension-Version": extensionVersion,
  };

  const response = await fetchWithDeadline(url, { ...options, headers }, { timeoutMs });

  if (response.status === 401) {
    await clearTokens();
    throw new AuthRequiredError("Session expired");
  }

  if (response.status === 426) {
    await browser.storage.local.set({ updateRequired: true });
    throw new ExtensionOutdatedError("Extension update required");
  }

  return response;
}
