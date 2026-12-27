import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MainView, WindowSnapshot } from "../../lib/ipc";
import * as ipc from "../../lib/ipc";
import { renderWindow } from "../../test/render";
import { type AppPage, SettingsView } from "./SettingsView";

vi.mock("../../lib/ipc");

const LINKEDIN_PHOTO = "data:image/png;base64,bGlua2VkaW4=";
const USER_PHOTO = "data:image/png;base64,dXNlcg==";
const INITIALS_AND_NAME = /^ALAda Lovelace$/u;
const navigate = vi.fn<(view: MainView) => void>();

function snapshot(overrides: Partial<WindowSnapshot> = {}): WindowSnapshot {
  return {
    attention: true,
    badge: "none",
    badgeLabel: "Up to date",
    connectComputer: "",
    connectNewName: "",
    connectOldName: "",
    connectPhase: "connected",
    defaultServer: true,
    displayName: "Ada Lovelace",
    email: "ada@example.com",
    linkedinConnected: true,
    linkedinName: "Grace Hopper",
    linkedinPhoto: null,
    needsMove: false,
    nextSync: null,
    paused: false,
    peopleAdded: false,
    platform: "windows",
    primaryAction: null,
    serverAddress: "https://usebondery.com",
    serverHost: "usebondery.com",
    showSyncNow: true,
    signedIn: true,
    startAtLogin: true,
    status: "ok",
    statusLine: "LinkedIn: synced today at 02:14 · 3 added",
    userPhoto: null,
    version: "0.1.0",
    ...overrides,
  };
}

function App({ initial, notice = false }: { initial: AppPage; notice?: boolean }) {
  const [page, setPage] = useState<AppPage>(initial);
  return (
    <SettingsView
      notice={notice}
      onNavigate={(view) => {
        navigate(view);
        if (view !== "welcome") {
          setPage(view as AppPage);
        }
      }}
      page={page}
    />
  );
}

async function open(page: AppPage, overrides: Partial<WindowSnapshot> = {}) {
  vi.mocked(ipc.windowSnapshot).mockResolvedValue(snapshot(overrides));
  renderWindow(<App initial={page} />);
  await screen.findByRole("button", { name: "Settings, Ada Lovelace" });
  return userEvent.setup();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(ipc.onBridgeChanged).mockResolvedValue(() => undefined);
});

describe("sidebar", () => {
  it("marks the open page and moves focus to its heading", async () => {
    const user = await open("sync");
    expect(screen.getByRole("heading", { level: 1, name: "Sync" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Sync" })).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Settings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("button", { name: "Sync" })).not.toHaveAttribute("aria-current");
  });

  it("has the order of the web app: Open Bondery, Sync, Synced people, Settings, account", async () => {
    await open("sync");
    const names = within(screen.getByRole("navigation"))
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    expect(names).toStrictEqual([
      "Open Bondery",
      "Sync",
      "Synced people",
      "Settings",
      "Settings, Ada Lovelace",
    ]);
  });

  it("shows initials without a photo, and no server on the card", async () => {
    await open("sync");
    const card = screen.getByRole("button", { name: "Settings, Ada Lovelace" });
    expect(card).toHaveTextContent(INITIALS_AND_NAME);
    expect(card.querySelector("img")).toBeNull();
  });

  it("shows the photos when the core has them", async () => {
    await open("sync", { linkedinPhoto: LINKEDIN_PHOTO, userPhoto: USER_PHOTO });
    const card = screen.getByRole("button", { name: "Settings, Ada Lovelace" });
    expect(card.querySelector("img")).toHaveAttribute("src", USER_PHOTO);
    expect(screen.getByRole("main").querySelector(`img[src="${LINKEDIN_PHOTO}"]`)).not.toBeNull();
  });

  it("gives the status of the badge to the Sync item", async () => {
    await open("general", { badge: "attention", badgeLabel: "Action needed" });
    expect(screen.getByRole("button", { name: "Sync , Action needed" })).toBeInTheDocument();
  });
});

describe("sync page", () => {
  it("lists the status, the daily run, pause and the account in that order", async () => {
    await open("sync");
    const text = screen.getByRole("main").textContent ?? "";
    const at = ["Up to date", "Daily sync", "Pause syncing", "Grace Hopper"].map((title) =>
      text.indexOf(title),
    );
    expect(at).toStrictEqual([...at].sort((a, b) => a - b));
    expect(at).not.toContain(-1);
  });

  it.each([
    ["ok", "LinkedIn: synced today", "The next sync starts on its own."],
    ["offline", "Waiting for internet", "Waiting for internet"],
  ])("tells why sync now is off while the status is %s", async (status, statusLine, reason) => {
    const user = await open("sync", { nextSync: "14:30", showSyncNow: false, status, statusLine });
    const button = screen.getByRole("button", { name: "Sync now" });
    await user.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
    await user.click(button);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(ipc.syncNow).not.toHaveBeenCalled();
    expect(screen.getByText("Next sync: 14:30", { exact: false })).toBeInTheDocument();
  });

  it("runs the primary action of the status", async () => {
    vi.mocked(ipc.runTrayAction).mockResolvedValue(null);
    const user = await open("sync", {
      badge: "attention",
      badgeLabel: "Action needed",
      linkedinConnected: false,
      primaryAction: { id: "connect_linkedin", label: "Connect LinkedIn…" },
      statusLine: "LinkedIn isn't connected",
    });
    await user.click(screen.getByRole("button", { name: "Connect LinkedIn…" }));
    expect(ipc.runTrayAction).toHaveBeenCalledExactlyOnceWith("connect_linkedin");
    expect(screen.queryByRole("button", { name: "Disconnect" })).not.toBeInTheDocument();
  });

  it("shows a success toast after a LinkedIn sign-in", async () => {
    vi.mocked(ipc.windowSnapshot).mockResolvedValue(snapshot());
    renderWindow(<App initial="sync" notice />);
    expect(await screen.findByRole("alert")).toHaveTextContent("LinkedIn is connected.");
  });
});

describe("switch rows", () => {
  it("moves at once and goes back when saving fails", async () => {
    let fail: (reason: Error) => void = () => undefined;
    vi.mocked(ipc.setPaused).mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const user = await open("sync");
    const pause = screen.getByRole("switch", { name: "Pause syncing" });
    await user.click(pause);
    expect(pause).toBeChecked();
    expect(pause).toBeDisabled();
    fail(new Error("refused"));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.");
    expect(pause).not.toBeChecked();
    expect(pause).toBeEnabled();
  });
});

describe("confirm dialogs", () => {
  it("focuses Cancel and cannot close while the action runs", async () => {
    vi.mocked(ipc.disconnectLinkedIn).mockReturnValue(Promise.race<never>([]));
    const user = await open("sync");
    await user.click(screen.getByRole("button", { name: "Disconnect" }));
    const dialog = within(await screen.findByRole("dialog"));
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await vi.waitFor(() => expect(cancel).toHaveFocus());
    await user.click(dialog.getByRole("button", { name: "Disconnect" }));
    expect(cancel).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("stays open and shows a toast when the action fails", async () => {
    vi.mocked(ipc.removeAllData).mockRejectedValue(new Error("refused"));
    const user = await open("general");
    await user.click(screen.getByRole("button", { name: "Remove and quit" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Remove and quit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("asks before sign-out, then shows Welcome", async () => {
    vi.mocked(ipc.signOut).mockResolvedValue(null);
    const user = await open("general");
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Sign out" }),
    );
    expect(ipc.signOut).toHaveBeenCalledExactlyOnceWith();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith("welcome"));
  });

  it("changes the server from one dialog", async () => {
    vi.mocked(ipc.changeServer).mockReturnValue(Promise.race<never>([]));
    const user = await open("general");
    await user.click(screen.getByRole("button", { name: "Use a different server" }));
    const dialog = within(await screen.findByRole("dialog"));
    const confirm = dialog.getByRole("button", { name: "Sign out and continue" });
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    await user.hover(confirm);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("The server address is missing.");
    await user.click(confirm);
    expect(ipc.changeServer).not.toHaveBeenCalled();
    await user.type(dialog.getByRole("textbox", { name: "Server address" }), "crm.example.com");
    await user.click(confirm);
    expect(ipc.changeServer).toHaveBeenCalledExactlyOnceWith("crm.example.com");
    expect(navigate).toHaveBeenCalledWith("welcome");
  });
});

describe("settings page", () => {
  it("opens from the profile card, and marks only the Settings entry", async () => {
    const user = await open("sync");
    await user.click(screen.getByRole("button", { name: "Settings, Ada Lovelace" }));
    expect(navigate).toHaveBeenCalledWith("general");
    expect(await screen.findByText("ada@example.com")).toBeInTheDocument();
    expect(document.querySelectorAll('nav [aria-current="page"]')).toHaveLength(1);
  });

  it("holds the cards of one page, in order", async () => {
    await open("general");
    const text = screen.getByRole("main").textContent ?? "";
    const at = [
      "Account",
      "Preferences",
      "Startup",
      "Notifications",
      "Support",
      "Data on this computer",
    ].map((title) => text.indexOf(title));
    expect(at).toStrictEqual([...at].sort((a, b) => a - b));
    expect(at).not.toContain(-1);
  });

  it("disables start at login outside Applications", async () => {
    const user = await open("general", { needsMove: true, platform: "macos" });
    const autostart = screen.getByRole("switch", { name: "Auto-launch" });
    const before = (autostart as HTMLInputElement).checked;
    expect(autostart).toHaveAttribute("aria-disabled", "true");
    expect(autostart).toHaveAccessibleDescription(
      expect.stringContaining("drag it into the Applications folder"),
    );
    await user.click(autostart);
    expect((autostart as HTMLInputElement).checked).toBe(before);
  });

  it("opens the account settings of the web app", async () => {
    const user = await open("general");
    await user.click(screen.getByRole("button", { name: "Account settings" }));
    expect(ipc.openAccountSettings).toHaveBeenCalledExactlyOnceWith();
  });

  it("offers a new read when the data cannot load", async () => {
    vi.mocked(ipc.windowSnapshot).mockRejectedValueOnce(new Error("refused"));
    vi.mocked(ipc.windowSnapshot).mockResolvedValue(snapshot());
    const user = userEvent.setup();
    renderWindow(<App initial="general" />);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("switch", { name: "Tell me when new people are added" }));
  });
});
