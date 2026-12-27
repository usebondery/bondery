import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  AppInfo,
  BridgeStatus,
  MainView,
  SignedIn,
  SyncedPeople_Serialize as SyncedPeople,
  ThemeChoice,
  TrayPopupView,
  UiPreferences,
  ViewTarget,
  WelcomeView,
  WindowAction,
  WindowSnapshot,
} from "./bindings";
import { commands } from "./bindings";

export type {
  AppInfo,
  BridgeStatus,
  MainView,
  PrimaryAction,
  SignedIn,
  // What the app receives. The plain names also allow the form that Rust would read.
  SyncedPeople_Serialize as SyncedPeople,
  SyncedPerson_Serialize as SyncedPerson,
  ThemeChoice,
  TrayBadge,
  TrayPopupView,
  TrayRow,
  UiPreferences,
  ViewTarget,
  WelcomeView,
  WindowAction,
  WindowSnapshot,
} from "./bindings";

/** Rust sends this when it opens or moves the main window to a view. */
export function onMainView(handler: (target: ViewTarget) => void): Promise<UnlistenFn> {
  return listen<ViewTarget>("main-view", (event) => handler(event.payload));
}

/** Rust sends this when sign-in, pause, LinkedIn state or a run changes. */
export function onBridgeChanged(handler: () => void): Promise<UnlistenFn> {
  return listen("bridge-changed", () => handler());
}

export function mainView(): Promise<ViewTarget> {
  return commands.mainView();
}

/** A move inside the window. Rust answers with the view the page may show. */
export function navigateMain(view: MainView): Promise<ViewTarget> {
  return commands.navigateMain(view);
}

export function skipLinkedIn(): Promise<null> {
  return commands.skipLinkedin();
}

export function finishSetup(): Promise<null> {
  return commands.finishSetup();
}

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

/** Opens the settings of the Bondery web app in the browser. */
export function openAccountSettings(): Promise<null> {
  return commands.openAccountSettings();
}

export function openImport(): Promise<null> {
  return commands.openImport();
}

export function openPeople(): Promise<null> {
  return commands.openPeople();
}

/** One page of the people that Bondery Bridge added or read, newest first. */
export function syncedPeople(search: string, offset: number): Promise<SyncedPeople> {
  return commands.syncedPeople(search, offset);
}

/** The photo of a listed person as a `data:` URL. */
export function syncedPersonPhoto(personId: string): Promise<string | null> {
  return commands.syncedPersonPhoto(personId);
}

/** Opens one person of the Bondery web app in the browser. */
export function openPerson(personId: string): Promise<null> {
  return commands.openPerson(personId);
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

/** The language (already resolved) and theme that the core stores for this computer. */
export function uiPreferences(): Promise<UiPreferences> {
  return commands.uiPreferences();
}

export function setUiLanguage(language: string): Promise<null> {
  return commands.setUiLanguage(language);
}

export function setUiTheme(theme: ThemeChoice): Promise<null> {
  return commands.setUiTheme(theme);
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

/** Run a tray menu action. `action` is a row id from the core menu. */
export function runTrayAction(action: string): Promise<null> {
  return commands.runTrayAction(action);
}

export function windowControl(action: WindowAction): Promise<void> {
  return commands.windowControl(action);
}

/** Open the download section of the web app on the server of the last sign-in. */
export function openDownload(): Promise<void> {
  return commands.openDownload();
}

export function trayPopupView(): Promise<TrayPopupView> {
  return commands.trayPopupView();
}

/** `height` is in CSS pixels. */
export function trayPopupLayout(height: number): Promise<void> {
  return commands.trayPopupLayout(height);
}

export function trayPopupHide(): Promise<void> {
  return commands.trayPopupHide();
}

export function isWindowMaximized(): Promise<boolean> {
  return getCurrentWindow().isMaximized();
}

export function onWindowResized(handler: () => void): Promise<UnlistenFn> {
  return getCurrentWindow().onResized(() => handler());
}
