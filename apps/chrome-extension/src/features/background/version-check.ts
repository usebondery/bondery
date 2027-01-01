import { isVersionBelow } from "@bondery/helpers";
import { readJson } from "@bondery/helpers/boundary";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { browser } from "wxt/browser";
import { z } from "zod";
import { config } from "../../config";
import { updateActionContextIndicator } from "./badge";

const MANIFEST_TIMEOUT_MS = 15_000;

const manifestSchema = z.object({
  extension: z.object({
    latestVersion: z.string().min(1).optional(),
    minVersion: z.string().min(1),
  }),
});

/**
 * Fetches the public extension manifest and stores a non-blocking update nudge
 * when the installed version is below `latestVersion` (current production CalVer).
 * HTTP 426 / `minVersion` remains the hard API floor.
 */
export async function checkVersionCompatibility(): Promise<void> {
  try {
    const response = await fetchWithDeadline(`${config.apiUrl}/extension/manifest`, undefined, {
      timeoutMs: MANIFEST_TIMEOUT_MS,
    });
    if (!response.ok) {
      return;
    }

    const { extension } = await readJson(response, manifestSchema, "GET extension manifest");
    const latestVersion = extension.latestVersion ?? extension.minVersion;

    const currentVersion = browser.runtime.getManifest().version;
    const updateRequired = isVersionBelow(currentVersion, latestVersion);

    await browser.storage.local.set({ updateRequired });
    await updateActionContextIndicator();
  } catch {
    // Network errors are non-fatal; keep the previous stored value.
  }
}
