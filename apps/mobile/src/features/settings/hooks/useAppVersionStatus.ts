import { API_ROUTES, isVersionBelow } from "@bondery/helpers";
import { detachPromise } from "@bondery/helpers/async";
import { readJson } from "@bondery/helpers/boundary";
import * as Network from "expo-network";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { API_URL } from "../../../lib/config";
import { isDeviceOffline, STATUS_PROBE_TIMEOUT_MS } from "./probeNetwork";

const manifestSchema = z.object({
  mobile: z.object({ latestVersion: z.string().trim().min(1) }),
});

type AppVersionStatus = "checking" | "latest" | "offline" | "outdated" | "unreachable";

type VersionProbe = { latestVersion: string | null; status: AppVersionStatus };

async function probeLatestAppVersion(): Promise<string | null> {
  if (!API_URL) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STATUS_PROBE_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_URL}${API_ROUTES.MOBILE}/manifest`, {
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const { mobile } = await readJson(response, manifestSchema, "GET /mobile/manifest");
    return mobile.latestVersion;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function useAppVersionStatus(currentVersion: string) {
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<AppVersionStatus>("checking");

  const applyProbe = useCallback((result: VersionProbe) => {
    setLatestVersion(result.latestVersion);
    setStatus(result.status);
  }, []);

  /** Probes the server and returns the result. It sets no state. */
  const probe = useCallback(async (): Promise<VersionProbe> => {
    if (await isDeviceOffline()) {
      return { latestVersion: null, status: "offline" };
    }

    const advertised = await probeLatestAppVersion();
    if (!advertised) {
      return { latestVersion: null, status: "unreachable" };
    }

    return {
      latestVersion: advertised,
      status: isVersionBelow(currentVersion, advertised) ? "outdated" : "latest",
    };
  }, [currentVersion]);

  const refresh = useCallback(async () => {
    setStatus("checking");
    applyProbe(await probe());
  }, [applyProbe, probe]);

  useEffect(() => {
    // The state starts as "checking", so the first probe needs no reset.
    detachPromise(probe().then(applyProbe));

    const subscription = Network.addNetworkStateListener(() => {
      detachPromise(refresh());
    });

    return () => {
      subscription.remove();
    };
  }, [applyProbe, probe, refresh]);

  useFocusEffect(
    useCallback(() => {
      detachPromise(refresh());
    }, [refresh]),
  );

  return {
    isChecking: status === "checking",
    latestVersion,
    refresh,
    status,
  };
}

export type { AppVersionStatus };
export { useAppVersionStatus };
