import type { AppInfo, BridgeStatus, SignedIn, WelcomeView, WindowSnapshot } from "./bindings";
import { commands } from "./bindings";

export type {
  AppInfo,
  BridgeStatus,
  SignedIn,
  WelcomeView,
  WindowSnapshot,
} from "./bindings";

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

export function welcomeView(): Promise<WelcomeView> {
  return commands.welcomeState();
}

export function windowSnapshot(): Promise<WindowSnapshot> {
  return commands.windowSnapshot();
}

export function cancelSignIn(): Promise<void> {
  return commands.cancelSignIn();
}

export function openBondery(): Promise<null> {
  return commands.openBondery();
}

export function openImport(): Promise<null> {
  return commands.openImport();
}

export function openPeople(): Promise<null> {
  return commands.openPeople();
}

export function openSignInLink(): Promise<null> {
  return commands.openSignInLink();
}

export function openLinkedInPassword(): Promise<void> {
  return commands.openLinkedinPassword();
}

export function connectLinkedInStart(): Promise<null> {
  return commands.connectLinkedinStart();
}

export function connectLinkedInCancel(): Promise<null> {
  return commands.connectLinkedinCancel();
}

export function connectLinkedInShow(): Promise<null> {
  return commands.connectLinkedinShow();
}

export function connectLinkedInSwitch(): Promise<null> {
  return commands.connectLinkedinSwitch();
}

export function connectLinkedInStay(): Promise<null> {
  return commands.connectLinkedinStay();
}

export function connectLinkedInHere(): Promise<null> {
  return commands.connectLinkedinHere();
}

export function openNotificationSettings(): Promise<void> {
  return commands.openNotificationSettings();
}

export function openApplicationsFolder(): Promise<void> {
  return commands.openApplicationsFolder();
}

export function continueWithoutMove(): Promise<void> {
  return commands.continueWithoutMove();
}

export function offerAttentionTest(): Promise<void> {
  return commands.offerAttentionTest();
}

export function setPaused(paused: boolean): Promise<null> {
  return commands.setPaused(paused);
}

export function setStartAtLogin(enabled: boolean): Promise<null> {
  return commands.setStartAtLogin(enabled);
}

export function setPeopleAdded(enabled: boolean): Promise<null> {
  return commands.setPeopleAdded(enabled);
}

export function setAttention(enabled: boolean): Promise<null> {
  return commands.setAttention(enabled);
}

export function setUpdatesAuto(enabled: boolean): Promise<null> {
  return commands.setUpdatesAuto(enabled);
}

export function setUiLocale(localeTag: string): Promise<null> {
  return commands.setUiLocale(localeTag);
}

export function disconnectLinkedIn(): Promise<null> {
  return commands.disconnectLinkedin();
}

export function exportDiagnostics(): Promise<string> {
  return commands.exportDiagnostics();
}

export function syncNow(): Promise<null> {
  return commands.syncNow();
}

export function removeAllData(): Promise<null> {
  return commands.removeAllData();
}

export function uninstallBridge(): Promise<null> {
  return commands.uninstall();
}
