import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WindowSnapshot } from "../../lib/ipc";
import { renderWindow } from "../../test/render";
import { SettingsPanel } from "./SettingsPanel";

function snapshot(overrides: Partial<WindowSnapshot> = {}): WindowSnapshot {
  return {
    attention: true,
    connectComputer: "",
    connectNewName: "",
    connectOldName: "",
    connectPhase: "disclosure",
    defaultServer: true,
    displayName: "Ada Lovelace",
    email: "ada@example.com",
    linkedinConnected: true,
    linkedinName: "Ada Lovelace",
    needsMove: false,
    nextSync: null,
    paused: false,
    peopleAdded: false,
    picture: null,
    platform: "linux",
    serverAddress: "https://usebondery.com",
    serverHost: "usebondery.com",
    showSyncNow: true,
    signedIn: true,
    startAtLogin: true,
    status: "ok",
    statusLine: "LinkedIn: synced today at 02:14 · 3 added",
    updatesAuto: true,
    version: "0.1.0",
    ...overrides,
  };
}

function handlers() {
  return {
    onAttention: vi.fn(),
    onChangeServer: vi.fn(),
    onDisconnect: vi.fn(),
    onExport: vi.fn(),
    onOpenBondery: vi.fn(),
    onOpenNotificationSettings: vi.fn(),
    onPause: vi.fn(),
    onPeopleAdded: vi.fn(),
    onRemoveAllData: vi.fn(),
    onSignOut: vi.fn(),
    onStartAtLogin: vi.fn(),
    onSyncNow: vi.fn(),
    onUninstall: vi.fn(),
    onUpdatesAuto: vi.fn(),
  };
}

describe("settings panel", () => {
  it("focuses the heading and shows the general tab", () => {
    renderWindow(<SettingsPanel exportMessage={null} snapshot={snapshot()} {...handlers()} />);
    expect(screen.getByRole("heading", { name: "Settings" })).toHaveFocus();
    expect(screen.getByText("This version does not check for updates.")).toBeInTheDocument();
    expect(screen.getByText("Version 0.1.0")).toBeInTheDocument();
  });

  it("hides sync now until the next time has passed", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(
      <SettingsPanel
        exportMessage={null}
        snapshot={snapshot({ nextSync: "14:30", showSyncNow: false })}
        {...props}
      />,
    );
    await user.click(screen.getByRole("tab", { name: "Sync" }));
    const sync = screen.getByRole("button", { name: "Next sync: 14:30" });
    expect(sync).toBeDisabled();
    expect(screen.getByRole("button", { name: "Pause syncing" })).toBeEnabled();
  });

  it("offers resume when syncing is paused", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(
      <SettingsPanel
        exportMessage={null}
        snapshot={snapshot({ paused: true, status: "paused" })}
        {...props}
      />,
    );
    await user.click(screen.getByRole("tab", { name: "Sync" }));
    await user.click(screen.getByRole("button", { name: "Resume syncing" }));
    expect(props.onPause).toHaveBeenCalledWith(false);
  });
});

describe("settings confirms", () => {
  it("confirms disconnect, sign-out, and a different server", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(<SettingsPanel exportMessage={null} snapshot={snapshot()} {...props} />);

    await user.click(screen.getByRole("tab", { name: "Sync" }));
    await user.click(screen.getByRole("button", { name: "Disconnect" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Disconnect" }),
    );
    expect(props.onDisconnect).toHaveBeenCalledWith();

    await user.click(screen.getByRole("tab", { name: "Account" }));
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(screen.queryByText("usebondery.com")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sign out" }));
    expect(props.onSignOut).toHaveBeenCalledWith();
  });

  it("shows the host and confirms a server change", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(
      <SettingsPanel
        exportMessage={null}
        snapshot={snapshot({
          defaultServer: false,
          serverHost: "bondery.example.com",
        })}
        {...props}
      />,
    );
    await user.click(screen.getByRole("tab", { name: "Account" }));
    expect(screen.getByText("bondery.example.com")).toBeInTheDocument();
    await user.type(
      screen.getByRole("textbox", { name: "Server address" }),
      "other.example.com{Enter}",
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Sign out of bondery.example.com?");
    await user.click(screen.getByRole("button", { name: "Sign out and continue" }));
    expect(props.onChangeServer).toHaveBeenCalledWith("other.example.com");
  });
});

describe("settings extras", () => {
  it("shows the notification helper and the attention switch", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(<SettingsPanel exportMessage={null} snapshot={snapshot()} {...props} />);
    expect(screen.getByText("Not seeing notifications?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open notification settings" }));
    expect(props.onOpenNotificationSettings).toHaveBeenCalledWith();
    await user.click(
      screen.getByRole("switch", { name: "Notify me when something needs attention" }),
    );
    expect(props.onAttention).toHaveBeenCalledWith(false);
  });

  it("keeps the Applications notice when the app is not in Applications", () => {
    renderWindow(
      <SettingsPanel
        exportMessage={null}
        snapshot={snapshot({ needsMove: true })}
        {...handlers()}
      />,
    );
    expect(
      screen.getByText("Launch at login and updates may not work", { exact: false }),
    ).toBeInTheDocument();
  });

  it("exports diagnostics from the advanced tab", async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderWindow(
      <SettingsPanel exportMessage="Diagnostics saved." snapshot={snapshot()} {...props} />,
    );
    await user.click(screen.getByRole("tab", { name: "Advanced" }));
    expect(screen.getByText("Diagnostics saved.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Export diagnostics" }));
    expect(props.onExport).toHaveBeenCalledWith();
    await user.click(screen.getByRole("button", { name: "Remove all data" }));
    expect(screen.getByText("Remove all Bondery Bridge data?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove and quit" }));
    expect(props.onRemoveAllData).toHaveBeenCalledWith();
  });

  it("shows a signed-out account", async () => {
    const user = userEvent.setup();
    renderWindow(
      <SettingsPanel
        exportMessage={null}
        snapshot={snapshot({ signedIn: false, status: "signed_out" })}
        {...handlers()}
      />,
    );
    await user.click(screen.getByRole("tab", { name: "Account" }));
    expect(screen.getByText("Not signed in")).toBeInTheDocument();
  });
});
