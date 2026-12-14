import { type AppInfo, type BridgeStatus, commands, type SignedIn } from "./bindings";

export type { AppInfo, BridgeStatus, SignedIn };

export function getAppInfo(): Promise<AppInfo> {
  return commands.appInfo();
}

export function getStatus(): Promise<BridgeStatus> {
  return commands.getStatus();
}

export function startSignIn(address?: string): Promise<SignedIn> {
  return commands.startSignIn(address ?? null);
}

export function signOut(): Promise<null> {
  return commands.signOut();
}

export function changeServer(address: string): Promise<SignedIn> {
  return commands.changeServer(address);
}
