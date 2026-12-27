import { detachPromise } from "@bondery/helpers/async";
import { useEffect, useState } from "react";
import { getAppInfo } from "./ipc";

/** `windows`, `macos` or `linux`. Null until Rust answers. */
export function useAppPlatform(): string | null {
  const [platform, setPlatform] = useState<string | null>(null);

  useEffect(() => {
    detachPromise(getAppInfo().then((info) => setPlatform(info.platform)));
  }, []);

  return platform;
}
