import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrayPopupView, TrayRow } from "../../lib/ipc";
import * as ipc from "../../lib/ipc";
import { renderWindow } from "../../test/render";
import { TrayPopup } from "./TrayPopup";

vi.mock("../../lib/ipc");

const listeners: { changed?: () => void } = {};

function action(id: string, label: string, extra: Partial<TrayRow> = {}): TrayRow {
  return { enabled: true, id, kind: "action", label, primary: false, ...extra } as TrayRow;
}

const separator: TrayRow = { kind: "separator" };

function view(middle: TrayRow[]): TrayPopupView {
  return {
    badge: "none",
    label: "Bondery Bridge: Up to date",
    line: "LinkedIn: synced today at 02:14 · 3 added",
    rows: [
      separator,
      ...middle,
      separator,
      action("open_bondery", "Open Bondery"),
      action("settings", "Settings…"),
      separator,
      action("quit", "Quit Bondery Bridge"),
    ],
    title: "Up to date",
  };
}

const ready = view([action("sync_now", "Sync now"), action("pause", "Pause syncing")]);

const HEADER = /^Up to date/u;
const item = (name: string | RegExp) => screen.getByRole("menuitem", { name });

async function open(data: TrayPopupView = ready) {
  vi.mocked(ipc.trayPopupView).mockResolvedValue(data);
  renderWindow(<TrayPopup />);
  const menu = await screen.findByRole("menu", { name: data.label });
  // The menu takes focus in an effect, which can run after the menu is in the page.
  await vi.waitFor(() => expect(menu).toHaveFocus());
  return userEvent.setup();
}

async function update(data: TrayPopupView) {
  vi.mocked(ipc.trayPopupView).mockResolvedValue(data);
  await act(async () => listeners.changed?.());
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    vi.fn(function observer() {
      return { disconnect: vi.fn(), observe: vi.fn() };
    }),
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    height: 250.4,
  } as DOMRect);
  vi.mocked(ipc.onBridgeChanged).mockImplementation(async (handler) => {
    listeners.changed = handler;
    return () => undefined;
  });
  vi.mocked(ipc.runTrayAction).mockResolvedValue(null);
  vi.mocked(ipc.trayPopupHide).mockResolvedValue();
  vi.mocked(ipc.trayPopupLayout).mockResolvedValue();
});

describe("tray popup", () => {
  it("focuses the menu with no row highlighted, and again when the window gets focus", async () => {
    const user = await open();
    expect(screen.getByRole("menu")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    fireEvent.focus(window);
    expect(screen.getByRole("menu")).toHaveFocus();
  });

  it("moves with arrows, Home, End and the first letter, and wraps", async () => {
    const user = await open();
    await user.keyboard("{ArrowUp}");
    expect(item("Quit Bondery Bridge")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(item(HEADER)).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(item("Sync now")).toHaveFocus();
    await user.keyboard("{End}");
    expect(item("Quit Bondery Bridge")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(item(HEADER)).toHaveFocus();
    await user.keyboard("s");
    expect(item("Sync now")).toHaveFocus();
    await user.keyboard("s");
    expect(item("Settings…")).toHaveFocus();
    await user.keyboard("s");
    expect(item("Sync now")).toHaveFocus();
  });

  it("runs the action with Enter and Space, and the header opens the window", async () => {
    const user = await open();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(ipc.runTrayAction).toHaveBeenLastCalledWith("open");
    await user.keyboard("{ArrowDown} ");
    expect(ipc.runTrayAction).toHaveBeenLastCalledWith("sync_now");
  });

  it("hides on Escape", async () => {
    const user = await open();
    await user.keyboard("{Escape}");
    expect(ipc.trayPopupHide).toHaveBeenCalledExactlyOnceWith();
  });

  it("lets a disabled information row take focus but not act", async () => {
    const user = await open(
      view([action("", "Next sync: 02:00", { enabled: false } as Partial<TrayRow>)]),
    );
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    const row = item("Next sync: 02:00");
    expect(row).toHaveFocus();
    expect(row).toHaveAttribute("aria-disabled", "true");
    await user.click(row);
    expect(ipc.runTrayAction).not.toHaveBeenCalled();
  });

  it("keeps focus on the same action after a live update, else goes to the header", async () => {
    const user = await open();
    await user.keyboard("{End}{ArrowUp}");
    expect(item("Settings…")).toHaveFocus();
    await update(view([action("pause", "Pause syncing")]));
    expect(item("Settings…")).toHaveFocus();
    await user.keyboard("{Home}{ArrowDown}");
    expect(item("Pause syncing")).toHaveFocus();
    await update(view([action("resume", "Resume syncing")]));
    expect(item(HEADER)).toHaveFocus();
  });
});

describe("tray popup data", () => {
  it("shows a way to the settings and Quit when the core gives no data", async () => {
    vi.mocked(ipc.trayPopupView).mockRejectedValue(new Error("no core"));
    renderWindow(<TrayPopup />);
    await screen.findByRole("menu", { name: "Bondery Bridge" });
    expect(screen.getByText("Bondery Bridge")).toBeInTheDocument();
    expect(screen.getAllByRole("menuitem").map((row) => row.textContent)).toEqual([
      "Settings…",
      "Quit Bondery Bridge",
    ]);
    await userEvent.setup().click(item("Quit Bondery Bridge"));
    expect(ipc.runTrayAction).toHaveBeenCalledExactlyOnceWith("quit");
  });

  it("reports its height once per change, and nothing before there is content", async () => {
    await open();
    expect(ipc.trayPopupLayout).toHaveBeenCalledExactlyOnceWith(251);
  });
});
