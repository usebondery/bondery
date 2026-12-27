import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ViewTarget, WindowSnapshot } from "../lib/ipc";
import * as ipc from "../lib/ipc";
import { renderWindow } from "../test/render";
import { BridgeApp } from "./BridgeApp";

vi.mock("../lib/ipc");

const listeners: { changed?: () => void; view?: (target: ViewTarget) => void } = {};

function target(view: ViewTarget["view"]): ViewTarget {
  return { linkedinConnectedNotice: false, view };
}

const snapshot = {
  attention: true,
  badge: "none",
  badgeLabel: "Up to date",
  connectPhase: "disclosure",
  displayName: "Ada Lovelace",
  linkedinName: "Grace Hopper",
  linkedinPhoto: null,
  nextSync: null,
  platform: "windows",
  primaryAction: null,
  serverHost: "usebondery.com",
  startAtLogin: true,
  userPhoto: null,
  version: "0.1.0",
} as WindowSnapshot;

async function emitView(view: ViewTarget["view"]) {
  await act(async () => listeners.view?.(target(view)));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(ipc.onMainView).mockImplementation(async (handler) => {
    listeners.view = handler;
    return () => undefined;
  });
  vi.mocked(ipc.onBridgeChanged).mockImplementation(async (handler) => {
    listeners.changed = handler;
    return () => undefined;
  });
  vi.mocked(ipc.mainView).mockResolvedValue(target("connect"));
  vi.mocked(ipc.navigateMain).mockImplementation(async (view) => target(view));
  vi.mocked(ipc.windowSnapshot).mockResolvedValue(snapshot);
  vi.mocked(ipc.getAppInfo).mockResolvedValue({ platform: "windows", version: "0.1.0" });
  vi.mocked(ipc.isWindowMaximized).mockResolvedValue(false);
  vi.mocked(ipc.onWindowResized).mockResolvedValue(() => undefined);
  vi.mocked(ipc.offerAttentionTest).mockResolvedValue();
  vi.mocked(ipc.skipLinkedIn).mockResolvedValue(null);
  vi.mocked(ipc.finishSetup).mockResolvedValue(null);
});

describe("main window", () => {
  it("shows the first view it reads, then follows the event", async () => {
    renderWindow(<BridgeApp />);
    expect(await screen.findByRole("heading", { name: "Connect LinkedIn" })).toBeInTheDocument();
    await emitView("sync");
    expect(screen.getByRole("heading", { name: "Sync" })).toBeInTheDocument();
    await emitView("general");
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
  });

  it("keeps a view event that arrives before the read resolves", async () => {
    let answer: (value: ViewTarget) => void = () => undefined;
    vi.mocked(ipc.mainView).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    renderWindow(<BridgeApp />);
    await vi.waitFor(() => expect(ipc.mainView).toHaveBeenCalledWith());
    await emitView("done");
    await act(async () => answer(target("connect")));
    expect(screen.getByRole("heading", { name: "You're all set" })).toBeInTheDocument();
  });

  it("asks Rust to move between pages, and an event can move back", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.mainView).mockResolvedValue(target("sync"));
    renderWindow(<BridgeApp />);
    await user.click(await screen.findByRole("button", { name: "Settings" }));
    expect(ipc.navigateMain).toHaveBeenCalledWith("general");
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    await emitView("sync");
    expect(screen.getByRole("heading", { name: "Sync" })).toBeInTheDocument();
  });

  it("shows the view Rust allows, not the one the page asked for", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.mainView).mockResolvedValue(target("sync"));
    vi.mocked(ipc.navigateMain).mockResolvedValue(target("welcome"));
    renderWindow(<BridgeApp />);
    await user.click(await screen.findByRole("button", { name: "Settings" }));
    expect(screen.queryByRole("heading", { level: 1, name: "Settings" })).not.toBeInTheDocument();
  });

  it("reads the page data again when the bridge changes", async () => {
    renderWindow(<BridgeApp />);
    await screen.findByRole("button", { name: "Continue to LinkedIn" });
    vi.mocked(ipc.windowSnapshot).mockResolvedValue({ ...snapshot, connectPhase: "waiting" });
    await act(async () => listeners.changed?.());
    expect(screen.getByRole("button", { name: "Show LinkedIn window" })).toBeInTheDocument();
  });

  it("skips LinkedIn from Connect", async () => {
    const user = userEvent.setup();
    renderWindow(<BridgeApp />);
    await user.click(await screen.findByRole("button", { name: "Not now" }));
    expect(ipc.skipLinkedIn).toHaveBeenCalledExactlyOnceWith();
  });

  it("names the LinkedIn account and finishes setup from Done", async () => {
    const user = userEvent.setup();
    vi.mocked(ipc.mainView).mockResolvedValue(target("done"));
    renderWindow(<BridgeApp />);
    expect(
      await screen.findByText("Connected as Grace Hopper", { exact: false }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(ipc.finishSetup).toHaveBeenCalledExactlyOnceWith();
  });

  it("keeps one panel through setup and marks the step", async () => {
    renderWindow(<BridgeApp />);
    const panel = await screen.findByRole("complementary", {
      name: "What Bondery Bridge never does",
    });
    const current = () => panel.querySelector('[aria-current="step"]');
    await vi.waitFor(() => expect(current()).toHaveTextContent("Connect LinkedIn"));
    expect(panel).toHaveTextContent("Ada Lovelace");
    await emitView("done");
    await vi.waitFor(() => expect(current()).toBeNull());
    expect(screen.getByRole("complementary")).toBe(panel);
  });
});
