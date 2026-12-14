import { type AppInfo, commands } from "./bindings";

export type { AppInfo };

export function getAppInfo(): Promise<AppInfo> {
  return commands.appInfo();
}
